import { deepmerge } from "deepmerge-ts";
import { execa, Result, ExecaError } from "execa";
import * as vscode from "vscode";
import { z } from "zod";

import { RuleSchema, Rule } from "./config";
import { Logger } from "./logger";

type RuleContext = {
  rule: Rule;
  ruleKey: string;
  conditionMatched?: boolean;
};

type Results = Record<string, Result | ExecaError>;
type ResultsMap = Record<string, Results>;

export class ToolManager {
  ruleContexts: RuleContext[] = [];
  oldRuleContexts: RuleContext[] = [];

  public static getConfig(): { rules: Rule[] } {
    const config = vscode.workspace.getConfiguration("conditionalConfig");
    const result = z.array(RuleSchema).safeParse(config.get("rules") ?? []);
    if (!result.success) {
      vscode.window.showErrorMessage(`Failed to parse configuration: ${result.error.message}`);
    }
    return { rules: result.data ?? [] };
  }

  public syncRules(): void {
    Logger.debug("Syncing rules...");
    const { rules } = ToolManager.getConfig();
    this.oldRuleContexts = [...this.ruleContexts];

    this.ruleContexts = rules.map((rule) => {
      const ruleKey = JSON.stringify(rule);
      const oldRuleContext = this.oldRuleContexts.find((ctx) => ctx.ruleKey === ruleKey);
      return {
        rule,
        ruleKey,
        conditionMatched: oldRuleContext?.conditionMatched,
      };
    });

    Logger.info(`Synced rules:`);
    Logger.info(`  [${this.ruleContexts.map((ctx) => ctx.rule.name).join(", ")}]`);
  }

  public async syncConditions(): Promise<void> {
    Logger.debug("Syncing conditions...");
    const workspaceFolders = vscode.workspace.workspaceFolders;
    const isWorkspaceEmpty = !workspaceFolders || workspaceFolders.length === 0;
    if (isWorkspaceEmpty) {
      this.ruleContexts.forEach((ctx) => {
        ctx.conditionMatched = !ctx.rule.condition?.when;
      });
      return;
    }

    const workspacePaths = workspaceFolders.map((w) => w.uri.fsPath);

    const conditionCommands = [
      ...new Set(
        this.ruleContexts.flatMap((ctx) => [
          ...(ctx.rule.condition?.when ?? []),
          ...(ctx.rule.condition?.whenNot ?? []),
        ]),
      ),
    ];
    const resultsMap: ResultsMap = Object.fromEntries(
      await Promise.all(
        workspacePaths.map(async (workspacePath) => [
          workspacePath,
          Object.fromEntries(
            await Promise.all(
              conditionCommands.map(async (cmd) => [cmd, await executeCommand(cmd, workspacePath)]),
            ),
          ),
        ]),
      ),
    );

    this.ruleContexts.forEach((ctx) => {
      ctx.conditionMatched = workspacePaths
        .map((workspacePath) => {
          const { when, whenNot } = ctx.rule.condition || {};
          const results = resultsMap[workspacePath]!;
          const isWhenSatisfied = !when || when.every((cmd) => results[cmd].exitCode === 0);
          const isWhenNotSatisfied =
            !whenNot || whenNot.every((cmd) => results[cmd].exitCode !== 0);

          return isWhenSatisfied && isWhenNotSatisfied;
        })
        .some(Boolean);
    });

    const matchedRuleNames = this.ruleContexts
      .filter((ctx) => ctx.conditionMatched)
      .map((ctx) => ctx.rule.name);
    const unmatchedRuleNames = this.ruleContexts
      .filter((ctx) => !ctx.conditionMatched)
      .map((ctx) => ctx.rule.name);
    Logger.info(`Synced conditions:`);
    Logger.info(`  matched: [${matchedRuleNames.join(", ")}]`);
    Logger.info(`  unmatched: [${unmatchedRuleNames.join(", ")}]`);
  }

  public async applyConfig(): Promise<void> {
    Logger.debug("Applying conditional config...");

    await this.syncConditions();

    const workspaceConfig = vscode.workspace.getConfiguration();

    const newConfigItems = this.ruleContexts
      .map((ctx) => (ctx.conditionMatched ? ctx.rule.then : ctx.rule.else))
      .filter((item) => item !== undefined);

    for (const newConfigItem of newConfigItems) {
      for (const [key, value] of Object.entries(newConfigItem)) {
        const oldValue = workspaceConfig.get(key);
        const mergedValue = deepmerge(oldValue, value);
        Logger.debug(`Currently "${key}" = ${JSON.stringify(oldValue)}`);
        if (JSON.stringify(mergedValue) === JSON.stringify(oldValue)) {
          Logger.debug(`No need to set "${key}" = ${JSON.stringify(mergedValue)}`);
          continue;
        }
        try {
          await workspaceConfig.update(key, mergedValue, vscode.ConfigurationTarget.Global);
          Logger.debug(`Set "${key}" = ${JSON.stringify(mergedValue)}`);
        } catch (e) {
          Logger.warn(`${e as string}`);
        }
      }
    }
  }
}

async function executeCommand(
  command: string,
  workspacePath: string,
): Promise<Result | ExecaError> {
  return await execa({
    shell: true,
    stdin: "ignore",
    cwd: workspacePath,
    reject: false,
  })`${command}`;
}
