import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import fs from 'node:fs/promises'
import path from 'node:path'

function safeProjectFileName(value = '') {
  const base = String(value || '')
    .trim()
    .replace(/[^\w\s.()가-힣-]/gu, '_')
    .replace(/\s+/g, '_')
    .slice(0, 160)
  const named = base || `storyboard_${Date.now()}.json`
  return named.toLowerCase().endsWith('.json') ? named : `${named}.json`
}

function localProjectSavePlugin() {
  return {
    name: 'local-project-save',
    configureServer(server) {
      server.middlewares.use('/__local_project_save', async (req, res, next) => {
        if (req.method !== 'POST') {
          next()
          return
        }
        try {
          let body = ''
          for await (const chunk of req) {
            body += chunk
            if (body.length > 25 * 1024 * 1024) {
              throw new Error('project payload too large')
            }
          }
          const payload = JSON.parse(body || '{}')
          const fileContents = typeof payload.fileContents === 'string' ? payload.fileContents : ''
          if (!fileContents.trim()) throw new Error('project payload is empty')
          JSON.parse(fileContents)

          const saveDir = path.resolve(process.cwd(), 'local_project_saves')
          const fileName = safeProjectFileName(payload.fileName)
          const targetPath = path.resolve(saveDir, fileName)
          if (!targetPath.startsWith(`${saveDir}${path.sep}`)) {
            throw new Error('invalid project save path')
          }

          await fs.mkdir(saveDir, { recursive: true })
          await fs.writeFile(targetPath, fileContents, 'utf8')
          const stat = await fs.stat(targetPath)
          if (!stat.size) throw new Error('saved project file is empty')

          res.setHeader('content-type', 'application/json')
          res.end(JSON.stringify({ ok: true, path: targetPath, size: stat.size }))
        } catch (error) {
          res.statusCode = 400
          res.setHeader('content-type', 'application/json')
          res.end(JSON.stringify({ ok: false, error: error?.message || String(error) }))
        }
      })
    },
  }
}

export default defineConfig({
  plugins: [react(), localProjectSavePlugin()],
})
