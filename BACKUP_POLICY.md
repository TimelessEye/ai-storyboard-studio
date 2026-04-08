# BACKUP POLICY

## GitHub
GitHub contains:
- source code
- markdown documentation
- safe configuration files

GitHub must NOT contain:
- API keys
- private reference assets
- large generated image exports
- local-only backups
- sensitive project JSON data unless intentionally sanitized

## Local Backup Path
Primary local backup folder:
- D:\\06_project\\ai-storyboard-studio_backups

## Cloud Backup
Recommended cloud backup targets:
- Google Drive
- OneDrive
- Dropbox

## Backup Naming Rule
Use names like:
- 2026-04-08_before_render_rewrite.zip
- 2026-04-08_project_state.json
- 2026-04-08_incident_checkpoint.zip

## When To Backup
- before architecture rewrite
- before risky refactor
- before branch restructuring
- after a stable milestone
