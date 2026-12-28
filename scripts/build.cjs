const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')

function expandInstallDir(base, existsSync, readdirSync, pathMod) {
  if (!base || !existsSync(base)) return []
  const dirs = [base]
  try {
    for (const entry of readdirSync(base)) {
      if (/^[0-9a-f]{10,40}$/i.test(entry)) dirs.push(pathMod.join(base, entry))
    }
  } catch {}
  return dirs.map(d => pathMod.join(d, 'resources/app'))
}

function candidateAppDirs({ env = process.env, platform = process.platform, homedir = os.homedir(),
  existsSync = fs.existsSync, readdirSync = fs.readdirSync } = {}) {
  const pathMod = platform === 'win32' ? path.win32 : path.posix
  if (env.VSCODE_APP) {
    return [env.VSCODE_APP, pathMod.join(env.VSCODE_APP, 'resources/app')]
  }
  const direct = []
  const installs = []
  if (platform === 'darwin') {
    direct.push(
      '/Applications/Visual Studio Code.app/Contents/Resources/app',
      pathMod.join(homedir, 'Applications/Visual Studio Code.app/Contents/Resources/app')
    )
  } else if (platform === 'win32') {
    if (env.LOCALAPPDATA) installs.push(pathMod.join(env.LOCALAPPDATA, 'Programs/Microsoft VS Code'))
    if (homedir) installs.push(pathMod.join(homedir, 'AppData/Local/Programs/Microsoft VS Code'))
    if (env.ProgramFiles) installs.push(pathMod.join(env.ProgramFiles, 'Microsoft VS Code'))
    else installs.push('C:\\Program Files\\Microsoft VS Code')
    if (env['ProgramFiles(x86)']) installs.push(pathMod.join(env['ProgramFiles(x86)'], 'Microsoft VS Code'))
  } else {
    installs.push('/opt/visual-studio-code', '/usr/share/code', '/usr/lib/code')
  }
  const expanded = installs.flatMap(base => expandInstallDir(base, existsSync, readdirSync, pathMod))
  return [...new Set([...direct.filter(d => existsSync(d)), ...expanded])]
}

function resolveToolchain({ root = path.resolve(__dirname, '..'), env = process.env,
  platform = process.platform, homedir = os.homedir(), existsSync = fs.existsSync,
  readdirSync = fs.readdirSync, resolveModule = id => require.resolve(id, { paths: [root] }) } = {}) {
  const pathMod = platform === 'win32' ? path.win32 : path.posix
  const candidates = candidateAppDirs({ env, platform, homedir, existsSync, readdirSync })
  const dtsApp = candidates.find(dir => existsSync(pathMod.join(dir, 'out/vscode-dts/vscode.d.ts')))
  const tsApp = candidates.find(dir => existsSync(pathMod.join(dir, 'extensions/node_modules/typescript/package.json')) ||
    existsSync(pathMod.join(dir, 'extensions/node_modules/typescript/lib/typescript.js')))

  let vscodeDts = dtsApp ? pathMod.join(dtsApp, 'out/vscode-dts/vscode.d.ts') : undefined
  let vscodeMeta = dtsApp ? pathMod.join(dtsApp, 'package.json') : undefined
  let dtsSource = dtsApp ? 'vscode' : undefined
  if (!vscodeDts) {
    try {
      vscodeDts = resolveModule('@types/vscode/index.d.ts')
      vscodeMeta = resolveModule('@types/vscode/package.json')
      dtsSource = '@types/vscode'
    } catch {}
  }

  let typescriptPath = tsApp ? pathMod.join(tsApp, 'extensions/node_modules/typescript') : undefined
  if (!typescriptPath) {
    try {
      typescriptPath = resolveModule('typescript')
    } catch {}
  }

  if (!vscodeDts || !typescriptPath) {
    throw Error(
      'Set VSCODE_APP to a VS Code resources/app directory containing extensions/node_modules/typescript and out/vscode-dts/vscode.d.ts, ' +
      'or run "npm install" to install devDependencies (typescript and @types/vscode).'
    )
  }
  return { vscodeDts, vscodeMeta, dtsSource, typescriptPath }
}

function build(root = path.resolve(__dirname, '..')) {
  const { vscodeDts, vscodeMeta, dtsSource, typescriptPath } = resolveToolchain({ root })
  const ts = require(typescriptPath)
  const config = ts.readConfigFile(path.join(root, 'tsconfig.json'), ts.sys.readFile)
  const parsed = ts.parseJsonConfigFileContent(config.config, ts.sys, root)
  const program = ts.createProgram([...parsed.fileNames, vscodeDts], parsed.options)
  const diagnostics = [config.error, ...parsed.errors, ...ts.getPreEmitDiagnostics(program)].filter(Boolean)
  if (!diagnostics.length) diagnostics.push(...program.emit().diagnostics)
  if (diagnostics.length) {
    console.error(ts.formatDiagnostics(diagnostics, {
      getCurrentDirectory: () => root, getCanonicalFileName: s => s, getNewLine: () => '\n'
    }))
    process.exitCode = 1
    return false
  }
  const version = vscodeMeta && fs.existsSync(vscodeMeta) ? require(vscodeMeta).version : 'unknown'
  const label = dtsSource === 'vscode' ? 'VS Code' : '@types/vscode'
  console.log('TypeScript', ts.version, label, version, 'OK')
  return true
}

if (require.main === module) build()
module.exports = { candidateAppDirs, resolveToolchain, build }
