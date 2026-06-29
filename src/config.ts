// oxlint-disable unicorn/no-thenable
import { z } from "zod";

const CommandInputSchema = z
  .union([z.string(), z.array(z.string())])
  .transform((val) => (Array.isArray(val) ? val : [val]));

export const RuleSchema = z.object({
  name: z.string().optional().describe("Name for this rule"),
  condition: z
    .object({
      when: CommandInputSchema.optional().describe(
        "Command(s) returning exit code 0 to enable rule. (.e.g, 'grep vite-plus package.json')",
      ),
      whenNot: CommandInputSchema.optional().describe(
        "Command(s) returning exit code 1 to enable rule. (.e.g, 'npm ls biome')",
      ),
    })
    .optional()
    .default({})
    .describe("Conditions for applying config"),
  then: z
    .record(z.string(), z.any())
    .describe("Config applied when condition is satisfied. (.e.g { 'oxc.enable': true })"),
  else: z
    .record(z.string(), z.any())
    .optional()
    .describe("Config applied when condition is not satisfied. (.e.g { 'oxc.enable': false })"),
});

export const ConfigSchema = z.object({
  "conditionalConfig.rules": z.array(RuleSchema).default([]).describe("Rule-based configuration"),
});

export type Config = z.infer<typeof ConfigSchema>;
export type Rule = z.infer<typeof RuleSchema>;
