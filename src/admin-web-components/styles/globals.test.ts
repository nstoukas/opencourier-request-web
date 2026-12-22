import fs from 'fs'
import os from 'os'
import path from 'path'

// Helper to convert CSS HSL string "H S% L%" into RGB [0..255]
function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  const c = (1 - Math.abs(2 * l - 1)) * s
  const hp = h / 60
  const x = c * (1 - Math.abs((hp % 2) - 1))
  let r1 = 0, g1 = 0, b1 = 0
  if (hp >= 0 && hp < 1) { r1 = c; g1 = x; b1 = 0 }
  else if (hp >= 1 && hp < 2) { r1 = x; g1 = c; b1 = 0 }
  else if (hp >= 2 && hp < 3) { r1 = 0; g1 = c; b1 = x }
  else if (hp >= 3 && hp < 4) { r1 = 0; g1 = x; b1 = c }
  else if (hp >= 4 && hp < 5) { r1 = x; g1 = 0; b1 = c }
  else if (hp >= 5 && hp <= 6) { r1 = c; g1 = 0; b1 = x }
  const m = l - c / 2
  return [
    Math.round((r1 + m) * 255),
    Math.round((g1 + m) * 255),
    Math.round((b1 + m) * 255),
  ]
}

// Helper to convert hex string "#RRGGBB" into RGB [0..255]
function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '')
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16),
  ]
}

// Helper to load and resolve tokens from design-system-new/opencourier/tokens.json
function loadTokens(tokensPath: string) {
  const tokensData = JSON.parse(fs.readFileSync(tokensPath, 'utf8'))
  const rawTokenMap = new Map<string, any>()
  for (const token of tokensData.color.tokens) {
    rawTokenMap.set(token.name, token.value)
  }

  function resolveLightHex(val: any): string {
    if (typeof val === 'string' && val.startsWith('{') && val.endsWith('}')) {
      const ref = val.slice(1, -1)
      if (!rawTokenMap.has(ref)) {
        throw new Error(`Referenced token not found: ${ref}`)
      }
      return resolveLightHex(rawTokenMap.get(ref))
    }
    if (val && typeof val === 'object' && val.light) {
      return resolveLightHex(val.light)
    }
    if (typeof val === 'string') {
      return val
    }
    throw new Error(`Cannot resolve token value: ${JSON.stringify(val)}`)
  }

  return { tokensData, rawTokenMap, resolveLightHex }
}

// Checks whether a sibling workspace directory exists; skips with a warning when absent (e.g. a lone clone).
function checkWorkspaceFolder(dirPath: string, label: string, warn: (message: string) => void = console.warn): boolean {
  if (fs.existsSync(dirPath)) return true
  warn(`WARNING: ${label} not found at ${dirPath}. Skipping workspace design parity checks.`)
  return false
}

// Compares two files byte for byte using Buffers so encoding or newline drift never slips past.
function filesMatchByteForByte(appFile: string, generatedFile: string): { match: boolean; appText: string; generatedText: string } {
  const appBytes = fs.readFileSync(appFile)
  const generatedBytes = fs.readFileSync(generatedFile)
  return {
    match: appBytes.equals(generatedBytes),
    appText: appBytes.toString('utf8'),
    generatedText: generatedBytes.toString('utf8'),
  }
}

describe('theme.css, globals.css and opencourier-theme.ts design foundation (row 307, spec 0082)', () => {
  const globalsCssPath = path.resolve(__dirname, 'globals.css')
  const themeCssPath = path.resolve(__dirname, 'theme.css')
  const tailwindThemePath = path.resolve(__dirname, '../../tailwind-config/opencourier-theme.ts')
  const tailwindConfigPath = path.resolve(__dirname, '../../../tailwind.config.ts')
  const appTsxPath = path.resolve(__dirname, '../../pages/_app.tsx')

  const tokensDir = path.resolve(__dirname, '../../../../design-system-new/opencourier')
  const tokensPath = path.join(tokensDir, 'tokens.json')
  const designBuildWebDir = path.resolve(__dirname, '../../../../design-system-build/out/web')
  const generatedThemeCssPath = path.join(designBuildWebDir, 'theme.css')
  const generatedTailwindThemePath = path.join(designBuildWebDir, 'tailwind-theme.ts')

  const globalsCss = fs.readFileSync(globalsCssPath, 'utf8')
  const themeCss = fs.readFileSync(themeCssPath, 'utf8')
  const tailwindTheme = fs.readFileSync(tailwindThemePath, 'utf8')
  const tailwindConfig = fs.readFileSync(tailwindConfigPath, 'utf8')
  const appTsx = fs.readFileSync(appTsxPath, 'utf8')

  it('contains no .dark block in globals.css or theme.css (light only, spec 0082)', () => {
    expect(globalsCss).not.toMatch(/\.dark\s*\{/)
    expect(themeCss).not.toMatch(/\.dark\s*\{/)
    // Hand-copied :root theme variables moved out of globals.css into generated theme.css.
    expect(globalsCss).not.toMatch(/:root\s*\{/)
  })

  it('imports theme.css before globals.css in _app.tsx and spreads opencourierTheme in tailwind.config.ts', () => {
    const themeImportIndex = appTsx.indexOf("import '../admin-web-components/styles/theme.css'")
    const globalsImportIndex = appTsx.indexOf("import '../admin-web-components/styles/globals.css'")
    expect(themeImportIndex).toBeGreaterThan(-1)
    expect(globalsImportIndex).toBeGreaterThan(themeImportIndex)

    expect(tailwindConfig).toContain("from './src/tailwind-config/opencourier-theme'")
    expect(tailwindConfig).toContain('...opencourierTheme')
  })

  // Skip cleanly with a warning when design-system-build/out/web is absent (lone clone outside the co-op workspace).
  const buildDirExists = checkWorkspaceFolder(designBuildWebDir, 'design-system-build/out/web')
  const describeOrSkipBuild = buildDirExists ? describe : describe.skip

  describeOrSkipBuild('byte-for-byte parity with design-system-build/out/web (spec 0082)', () => {
    it('src/admin-web-components/styles/theme.css equals design-system-build/out/web/theme.css byte for byte', () => {
      const result = filesMatchByteForByte(themeCssPath, generatedThemeCssPath)
      expect(result.appText).toBe(result.generatedText)
      expect(result.match).toBe(true)
    })

    it('src/tailwind-config/opencourier-theme.ts equals design-system-build/out/web/tailwind-theme.ts byte for byte', () => {
      const result = filesMatchByteForByte(tailwindThemePath, generatedTailwindThemePath)
      expect(result.appText).toBe(result.generatedText)
      expect(result.match).toBe(true)
    })
  })

  // Skip cleanly with a warning when design-system-new/opencourier/tokens.json is absent.
  const tokensExist = checkWorkspaceFolder(tokensPath, 'design-system-new/opencourier/tokens.json')
  const describeOrSkipTokens = tokensExist ? describe : describe.skip

  describeOrSkipTokens('tokens.json alignment in theme.css and opencourier-theme.ts', () => {
    it('defines a matching --<name> variable in :root for every hex color token in tokens.json (and defines overlay in opencourier-theme.ts)', () => {
      const { tokensData, resolveLightHex } = loadTokens(tokensPath)
      const rootMatch = themeCss.match(/:root\s*\{([^}]+)\}/)
      expect(rootMatch).toBeTruthy()
      const rootContent = rootMatch![1]

      // Collect all CSS variable names defined in :root (stripping leading '--')
      const rootVarNames = new Set<string>()
      for (const line of rootContent.split('\n')) {
        const trimmed = line.trim()
        if (trimmed.startsWith('--') && trimmed.includes(':')) {
          const varName = trimmed.split(':')[0].trim().replace(/^--/, '')
          rootVarNames.add(varName)
        }
      }

      // Every token in tokens.json color.tokens whose light value resolves to a hex color
      // must have a matching --<name> variable in :root.
      const missingTokens: string[] = []
      for (const token of tokensData.color.tokens) {
        const resolved = resolveLightHex(token.value)
        if (resolved.startsWith('#')) {
          if (!rootVarNames.has(token.name)) {
            missingTokens.push(token.name)
          }
        }
      }

      expect(missingTokens).toEqual([])

      // The one token whose value is rgba ('overlay', rgba(0, 0, 0, 0.5)) is the only one
      // allowed to be absent from :root, because opencourier-theme.ts defines it directly.
      const nonHexTokens = tokensData.color.tokens.filter(
        (token: any) => !resolveLightHex(token.value).startsWith('#')
      )
      expect(nonHexTokens.map((t: any) => t.name)).toEqual(['overlay'])
      expect(rootVarNames.has('overlay')).toBe(false)
      expect(tailwindTheme).toContain("overlay: 'rgba(0, 0, 0, 0.5)'")
    })

    it('matches every color variable in :root against tokens.json light value within 1/255 rounding', () => {
      const { rawTokenMap, resolveLightHex } = loadTokens(tokensPath)
      const rootMatch = themeCss.match(/:root\s*\{([^}]+)\}/)
      expect(rootMatch).toBeTruthy()
      const rootContent = rootMatch![1]

      const varLines = rootContent
        .split('\n')
        .map((l) => l.trim())
        .filter((l) => l.startsWith('--') && l.includes(':'))

      // Expect at least 50 theme variables in :root (radius + all light hex color tokens including border-strong and map-*)
      expect(varLines.length).toBeGreaterThan(50)

      for (const line of varLines) {
        const [keyPart, valPart] = line.split(':')
        const varName = keyPart.trim().replace(/^--/, '')
        const rawVal = valPart.replace(';', '').trim()

        // Non-color variable (radius) is checked directly
        if (varName === 'radius') {
          expect(rawVal).toBe('0.625rem')
          continue
        }

        // Variable must exist in tokens.json
        expect(rawTokenMap.has(varName)).toBe(true)

        const lightHex = resolveLightHex(rawTokenMap.get(varName))
        expect(lightHex.startsWith('#')).toBe(true)

        const [rToken, gToken, bToken] = hexToRgb(lightHex)

        // CSS value is "H S% L%"
        const parts = rawVal.split(/\s+/)
        expect(parts).toHaveLength(3)

        const h = parseFloat(parts[0])
        const s = parseFloat(parts[1]) / 100
        const l = parseFloat(parts[2]) / 100

        const [rCss, gCss, bCss] = hslToRgb(h, s, l)

        // Allow 1/255 rounding error per channel (diff <= 1.01 in [0..255] scale)
        expect(Math.abs(rToken - rCss)).toBeLessThanOrEqual(1.01)
        expect(Math.abs(gToken - gCss)).toBeLessThanOrEqual(1.01)
        expect(Math.abs(bToken - bCss)).toBeLessThanOrEqual(1.01)
      }
    })
  })

  describe('clean skip with warning when workspace design folder is absent, and mismatch detection', () => {
    it('logs a warning and returns false when the workspace design folder does not exist', () => {
      const warn = jest.fn()
      const missingDir = path.resolve(__dirname, '../../../../nonexistent-design-system-build/out/web')
      expect(checkWorkspaceFolder(missingDir, 'design-system-build/out/web', warn)).toBe(false)
      expect(warn).toHaveBeenCalledTimes(1)
      expect(warn.mock.calls[0][0]).toContain('Skipping')
      expect(warn.mock.calls[0][0]).toContain('design-system-build/out/web')
    })

    it('detects even a single-byte difference (such as a trailing space) between two files', () => {
      const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'oc-theme-parity-'))
      try {
        const a = path.join(tempDir, 'a.css')
        const b = path.join(tempDir, 'b.css')
        fs.writeFileSync(a, ':root {\n  --radius: 0.625rem;\n}\n')
        fs.writeFileSync(b, ':root {\n  --radius: 0.625rem; \n}\n')
        expect(filesMatchByteForByte(a, b).match).toBe(false)
      } finally {
        fs.rmSync(tempDir, { recursive: true, force: true })
      }
    })
  })
})
