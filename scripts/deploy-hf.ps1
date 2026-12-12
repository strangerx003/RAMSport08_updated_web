# Deploy RAMSport to a Hugging Face Docker Space.
#
# Usage:
#   $env:HF_TOKEN = "hf_..."            # write token: https://huggingface.co/settings/tokens
#   .\scripts\deploy-hf.ps1 -Space "username/space-name"
#
# The script stages a clean copy of the app (no node_modules, .next, docs or
# secrets), adds Hugging Face front matter to README.md, and pushes one commit
# to the Space repository. The Space must already exist with the Docker SDK.
param(
  [Parameter(Mandatory = $true)]
  [string]$Space,
  [string]$Token = $env:HF_TOKEN,
  [string]$Message = "Deploy RAMSport to Hugging Face"
)

$ErrorActionPreference = "Stop"

if (-not $Token) {
  throw "Set the HF_TOKEN environment variable (write token from https://huggingface.co/settings/tokens) or pass -Token."
}
if ($Space -notmatch "^[^/\s]+/[^/\s]+$") {
  throw "Space must look like 'username/space-name'."
}

$root = Split-Path -Parent $PSScriptRoot
$stage = Join-Path ([System.IO.Path]::GetTempPath()) ("ramsport-hf-" + [guid]::NewGuid().ToString("N"))

New-Item -ItemType Directory -Path $stage | Out-Null

$excludeDirs = @(
  ".git", ".next", "node_modules", "out", ".ramsport-data", ".backups",
  ".vercel", ".opencode", ".agents", "screenshots", ".chrome-qa",
  "Documents", "brand", "compliance", "docs", "supabase", "scripts"
)
$excludeFiles = @(
  ".env*", "*.log", "*.rbd", "*.fta", "*.data", "tsconfig.tsbuildinfo",
  "marketing-gates-verified.png"
)

$robocopyArgs = @($root, $stage, "/E", "/NFL", "/NDL", "/NJH", "/NJS", "/NP", "/R:1", "/W:1")
$robocopyArgs += "/XD"
$robocopyArgs += ($excludeDirs | ForEach-Object { Join-Path $root $_ })
$robocopyArgs += "/XF"
$robocopyArgs += $excludeFiles
& robocopy @robocopyArgs | Out-Null
if ($LASTEXITCODE -ge 8) {
  throw "robocopy failed with exit code $LASTEXITCODE"
}

# Hugging Face reads the YAML block at the top of README.md to choose the SDK.
$readmePath = Join-Path $stage "README.md"
$readme = Get-Content $readmePath -Raw
$frontMatter = @"
---
title: RAMSport
emoji: 🛠️
colorFrom: blue
colorTo: indigo
sdk: docker
app_port: 7860
pinned: false
---

"@
Set-Content -Path $readmePath -Value ($frontMatter + $readme) -NoNewline

git -C $stage init --initial-branch=main | Out-Null
git -C $stage config user.name "RAMSport Deploy"
git -C $stage config user.email "deploy@ramsport.local"
git -C $stage add -A
git -C $stage commit -m $Message | Out-Null

$encodedToken = [uri]::EscapeDataString($Token)
$remote = "https://user:$encodedToken@huggingface.co/spaces/$Space"

try {
  git -C $stage push --force $remote "main:main"
  if ($LASTEXITCODE -ne 0) { throw "git push failed with exit code $LASTEXITCODE" }
  Write-Host "Pushed to https://huggingface.co/spaces/$Space" -ForegroundColor Green
  Write-Host "Watch the build log in the Space's 'App' tab; it is ready when the status is 'Running'."
}
finally {
  Remove-Item -Recurse -Force $stage -ErrorAction SilentlyContinue
}
