/**
 * C# Execution Adapter (.NET Core / .NET 8+)
 * Compiles and runs using dotnet CLI.
 */

const fs = require("fs");
const path = require("path");
const { runCommand } = require("../local-sandbox");
const { RunnerResult } = require("../runner-contract");

class CSharpAdapter {
  constructor() {
    this.languageId = "csharp";
    this.runtimeName = ".NET C#";
  }

  async execute({ workspaceDir, sourceCode, harnessCode = "", stdin = "", timeoutMs = 8000 }) {
    try {
      const codeToRun = harnessCode || sourceCode;
      const programPath = path.join(workspaceDir, "Program.cs");
      fs.writeFileSync(programPath, codeToRun, "utf8");

      // Create minimal, zero-dependency .csproj
      const csprojPath = path.join(workspaceDir, "Solution.csproj");
      const csprojContent = `<Project Sdk="Microsoft.NET.Sdk">
  <PropertyGroup>
    <OutputType>Exe</OutputType>
    <TargetFramework>net8.0</TargetFramework>
    <ImplicitUsings>enable</ImplicitUsings>
    <Nullable>disable</Nullable>
    <SatelliteResourceLanguages>en</SatelliteResourceLanguages>
  </PropertyGroup>
</Project>`;
      fs.writeFileSync(csprojPath, csprojContent, "utf8");

      // Execute via dotnet run with no-restore optimization if possible
      const result = await runCommand({
        command: "dotnet",
        args: ["run", "--project", workspaceDir, "--no-launch-profile"],
        cwd: workspaceDir,
        stdin,
        timeoutMs,
      });

      return result;
    } catch (err) {
      return new RunnerResult({
        success: false,
        exitCode: 1,
        stderr: `C# adapter failure: ${err.message}`,
        error: err.message,
      });
    }
  }
}

module.exports = CSharpAdapter;
