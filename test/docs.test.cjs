const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const manifest = require('../package.json')

const root = path.resolve(__dirname, '..')
const repo = 'https://github.com/KawaiiSource/CodeChan'
const blob = repo + '/blob/HEAD/'
const userDocs = [
  'README.md',
  'README.tr.md',
  'CHANGELOG.md',
  'ASSET_LICENSE.md',
  'THIRD_PARTY_NOTICES.md',
  'docs/SETTINGS.md',
  'docs/TECHNICAL.md',
  'docs/TROUBLESHOOTING.md',
  'docs/DEVELOPMENT.md',
  'docs/tr/SETTINGS.md',
  'docs/tr/TECHNICAL.md',
  'docs/tr/TROUBLESHOOTING.md',
  'docs/tr/DEVELOPMENT.md'
]

function existsExactCase(absTarget) {
  const rel = path.relative(root, absTarget)
  if (!rel || rel.startsWith('..') || path.isAbsolute(rel)) return false
  let cur = root
  for (const part of rel.split(path.sep)) {
    const entries = fs.readdirSync(cur)
    if (!entries.includes(part)) return false
    cur = path.join(cur, part)
  }
  return fs.statSync(cur).isFile()
}

function stripCodeFences(md) {
  return md.replace(/(^|\n)(```|~~~)[^\n]*\n[\s\S]*?\n\2[ \t]*(?=\n|$)/g, '\n')
}

function extractLinks(md) {
  const clean = stripCodeFences(md)
  const links = []
  const re = /(!?)\[[^\]]*\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g
  let m
  while ((m = re.exec(clean)) !== null) {
    links.push({ isImage: m[1] === '!', target: m[2] })
  }
  return links
}

test('user-facing docs contain zero Easter egg triggers or secret strings', () => {
  const triggerPatterns = [
    /\bswarm\s+it\b/i,
    /\bimpress\s+me\b/i
  ]
  const secretPatterns = [
    /you summoned/i,
    /our mother/i,
    /easily impressed/i,
    /\bsenpai\b/i,
    /\bqueen\b/i,
    /\bkittens?\b/i,
    /\banne\b/i,
    /every\s+(third|3rd)/i,
    /her\s+3\./i,
    /her\s+üçüncü/i,
    /10\s+(?:small|original|colored|renkli|küçük)?\s*mascot/i,
    /10\s+maskot/i
  ]
  for (const rel of userDocs) {
    const content = fs.readFileSync(path.join(root, rel), 'utf8')
    const forbidden = rel === 'CHANGELOG.md'
      ? secretPatterns
      : [...triggerPatterns, ...secretPatterns]
    for (const pattern of forbidden) {
      assert.doesNotMatch(content, pattern, `Easter egg spoiler in ${rel}: ${pattern}`)
    }
  }
})

test('relative links exist with exact case, are packaged, and manifest/module versions match', () => {
  const pkgScript = fs.readFileSync(path.join(root, 'scripts/package.py'), 'utf8')
  assert.match(manifest.version, /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/)
  const psd1 = fs.readFileSync(path.join(root, 'modules/CodeChanEggs/CodeChanEggs.psd1'), 'utf8')
  const moduleVer = psd1.match(/ModuleVersion\s*=\s*'([^']+)'/)
  assert.ok(moduleVer, 'ModuleVersion missing in CodeChanEggs.psd1')
  assert.equal(moduleVer[1], manifest.version)

  assert.equal(manifest.publisher + '.' + manifest.name, 'kawaiisource.codechan-effects')
  assert.equal(manifest.repository.url, repo)
  assert.equal(manifest.homepage, repo + '#readme')
  assert.equal(manifest.bugs.url, repo + '/issues')
  const license = fs.readFileSync(path.join(root, 'LICENSE'), 'utf8')
  assert.ok(license.includes('Copyright (c) 2026 Dino'))

  for (const rel of userDocs) {
    const abs = path.join(root, rel)
    assert.ok(existsExactCase(abs), `Missing doc with exact case: ${rel}`)
    const content = fs.readFileSync(abs, 'utf8')
    for (const { isImage, target } of extractLinks(content)) {
      if (target.startsWith('#') || target.startsWith('mailto:')) continue
      if (/^https?:\/\//i.test(target)) {
        assert.equal(isImage, false, `External image/badge not allowed in offline docs: ${rel} -> ${target}`)
        if (!target.startsWith(blob)) continue
      }
      const cleanTarget = (target.startsWith(blob) ? target.slice(blob.length) : target).split('#')[0]
      const resolved = path.resolve(path.dirname(abs), cleanTarget)
      assert.ok(existsExactCase(resolved), `Broken or wrong-case link in ${rel}: ${target}`)
      const repoRel = path.relative(root, resolved).split(path.sep).join('/')
      assert.ok(pkgScript.includes(`"${repoRel}"`), `Linked file not in package.py allowlist: ${repoRel}`)
    }
  }
})

test('EN/TR README mutual links and VS Code Details / GitHub compatibility', () => {
  const en = fs.readFileSync(path.join(root, 'README.md'), 'utf8')
  const tr = fs.readFileSync(path.join(root, 'README.tr.md'), 'utf8')
  assert.ok(en.includes(`[Türkçe](${blob}README.tr.md)`))
  assert.ok(tr.includes(`[English](${blob}README.md)`))
  for (const name of ['SETTINGS.md', 'TECHNICAL.md', 'TROUBLESHOOTING.md', 'DEVELOPMENT.md']) {
    assert.ok(en.includes(`(${blob}docs/${name})`), `README.md missing docs/${name}`)
    assert.ok(tr.includes(`(${blob}docs/tr/${name})`), `README.tr.md missing docs/tr/${name}`)
  }
  for (const [label, md] of [['README.md', en], ['README.tr.md', tr]]) {
    assert.ok(md.includes('https://marketplace.visualstudio.com/items?itemName=kawaiisource.codechan-effects'))
    assert.ok(md.includes('`kawaiisource.codechan-effects`'))
    assert.ok(md.includes('`codechan-effects-1.2.0.vsix`'))
    assert.ok(md.includes('`kawaiisource.codechan-effects-1.2.0/docs/`'))
    assert.ok(md.includes(manifest.bugs.url))
    assert.doesNotMatch(md, /^>\s*\[!(?:NOTE|TIP|IMPORTANT|WARNING|CAUTION)\]/m, `GitHub-only alert in ${label}`)
    assert.doesNotMatch(md, /<(?:picture|img|div|script)\b/i, `Raw HTML tag in ${label}`)
  }

  const changelog = fs.readFileSync(path.join(root, 'CHANGELOG.md'), 'utf8')
  assert.ok(changelog.includes('## 1.2.0'))
  assert.ok(changelog.includes('## 1.1.3'))
  assert.ok(changelog.includes('## 1.1.2'))
  assert.ok(changelog.includes('## 1.1.1'))
  assert.ok(changelog.includes('## 1.1.0'))

  // Bilingual legal notices, clean .gitignore, no internal 1.0.12 reference, and Marketplace VSIX metadata
  const assetLic = fs.readFileSync(path.join(root, 'ASSET_LICENSE.md'), 'utf8')
  const thirdParty = fs.readFileSync(path.join(root, 'THIRD_PARTY_NOTICES.md'), 'utf8')
  assert.match(assetLic, /^# CodeChan Assets/m)
  assert.match(assetLic, /^# CodeChan varlıkları/m)
  assert.match(thirdParty, /^# Third-Party Notices/m)
  assert.match(thirdParty, /^# Üçüncü taraf bildirimleri/m)

  const gitignore = fs.readFileSync(path.join(root, '.gitignore'), 'utf8')
  assert.doesNotMatch(gitignore, /gitchan/i)

  for (const rel of ['docs/TROUBLESHOOTING.md', 'docs/tr/TROUBLESHOOTING.md']) {
    const content = fs.readFileSync(path.join(root, rel), 'utf8')
    assert.doesNotMatch(content, /\b1\.0\.12\b/, `Unreleased version reference in ${rel}`)
  }

  const pkgScript = fs.readFileSync(path.join(root, 'scripts/package.py'), 'utf8')
  assert.ok(pkgScript.includes('Microsoft.VisualStudio.Services.GitHubFlavoredMarkdown'))
  assert.ok(pkgScript.includes('Microsoft.VisualStudio.Services.Content.Pricing'))
  assert.ok(pkgScript.includes('<Tags>{tags}</Tags>'))
})

test('VSIX packager emits vsce-compatible XML declarations and unprefixed Addressable assets', () => {
  const pkgScript = fs.readFileSync(path.join(root, 'scripts/package.py'), 'utf8')
  assert.doesNotMatch(pkgScript, /\bd:Addressable\b/, 'd:Addressable breaks Marketplace CDN asset publishing')

  const xmlDecls = pkgScript.match(/<\?xml version="1\.0" encoding="utf-8"\?>/g) || []
  assert.equal(xmlDecls.length, 2, 'Both extension.vsixmanifest and [Content_Types].xml must include UTF-8 XML declarations')

  const requiredAssets = [
    ['Microsoft.VisualStudio.Code.Manifest', 'package.json'],
    ['Microsoft.VisualStudio.Services.Content.Details', 'README.md'],
    ['Microsoft.VisualStudio.Services.Content.Changelog', 'CHANGELOG.md'],
    ['Microsoft.VisualStudio.Services.Content.License', 'LICENSE']
  ]
  for (const [assetType, relFile] of requiredAssets) {
    const tag = `<Asset Type="${assetType}" Path="extension/${relFile}" Addressable="true"/>`
    assert.ok(pkgScript.includes(tag), `Missing vsce-compatible asset declaration: ${tag}`)
    assert.ok(pkgScript.includes(`"${relFile}"`), `Asset file missing from package.py allowlist: ${relFile}`)
    assert.ok(existsExactCase(path.join(root, relFile)), `Asset file missing on disk with exact case: ${relFile}`)
  }
})
