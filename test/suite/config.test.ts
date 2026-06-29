// oxlint-disable unicorn/no-thenable
import * as assert from "node:assert";

import { describe, afterEach, test } from "mocha";
import * as vscode from "vscode";

import { ToolManager } from "../../src/tool-manager";

describe("getConfig", () => {
  const cfg = () => vscode.workspace.getConfiguration("conditionalConfig");

  afterEach(async () => {
    await cfg().update("rules", undefined, vscode.ConfigurationTarget.Workspace);
  });

  test("getConfig returns empty rules when not set", async () => {
    await cfg().update("rules", undefined, vscode.ConfigurationTarget.Workspace);
    const config = ToolManager.getConfig();
    assert.deepStrictEqual(config.rules, []);
  });

  test("getConfig validates and returns parsed rules", async () => {
    await cfg().update(
      "rules",
      [
        {
          name: "Enable OXC for VitePlus projects",
          condition: {
            when: "grep vite-plus package.json",
          },
          then: {
            "oxc.enable": true,
          },
          else: {
            "oxc.enable": false,
          },
        },
      ],
      vscode.ConfigurationTarget.Workspace,
    );
    const config = ToolManager.getConfig();
    assert.strictEqual(config.rules.length, 1);
    assert.strictEqual(config.rules[0].name, "Enable OXC for VitePlus projects");
    assert.deepStrictEqual(config.rules[0].condition.when, ["grep vite-plus package.json"]);
    assert.deepStrictEqual(config.rules[0].then["oxc.enable"], true);
    assert.deepStrictEqual(config.rules[0].else!["oxc.enable"], false);
  });

  test("getConfig returns empty rules on invalid rule schema", async () => {
    await cfg().update(
      "rules",
      [
        {
          // Missing required 'then' field
          name: "Invalid rule",
          condition: {
            when: "echo 1",
          },
        },
      ],
      vscode.ConfigurationTarget.Workspace,
    );
    const fallbackConfig = ToolManager.getConfig();
    assert.deepEqual(fallbackConfig.rules, []);
  });
});
