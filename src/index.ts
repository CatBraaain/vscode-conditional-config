import * as vscode from "vscode";

import { Logger } from "./logger";
import { ToolManager } from "./tool-manager";

export async function activate(context: vscode.ExtensionContext) {
  Logger.info("Activating...");

  const toolManager = new ToolManager();
  toolManager.syncRules();
  await toolManager.applyConfig();

  context.subscriptions.push(
    vscode.workspace.onDidChangeConfiguration(async (event) => {
      if (event.affectsConfiguration("conditionalConfig.rules")) {
        Logger.debug("onDidChangeConfiguration start");
        toolManager.syncRules();
        await toolManager.applyConfig();
        Logger.debug("onDidChangeConfiguration end");
      }
    }),
    vscode.workspace.onDidOpenTextDocument(async (_event) => {
      Logger.debug("onDidOpenTextDocument start");
      toolManager.syncRules();
      await toolManager.applyConfig();
      Logger.debug("onDidOpenTextDocument end");
    }),
    vscode.workspace.onDidSaveTextDocument(async (_event) => {
      Logger.debug("onDidSaveTextDocument start");
      toolManager.syncRules();
      await toolManager.applyConfig();
      Logger.debug("onDidSaveTextDocument end");
    }),
    vscode.commands.registerCommand("conditionalConfig.applyConditionalConfig", async () => {
      toolManager.syncRules();
      await toolManager.applyConfig();
    }),
  );

  Logger.info("Activated");
}
