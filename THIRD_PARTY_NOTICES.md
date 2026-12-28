# Third-Party Notices · 1.1.0

**Language:** **English** · [Türkçe](#üçüncü-taraf-bildirimleri--110)

CodeChan has zero runtime npm dependencies, no bundled third-party code, and no third-party art assets. No code was copied from the tools or references below, and none of them are redistributed in the VSIX package.

- [TypeScript](https://github.com/microsoft/TypeScript) · Microsoft, Apache-2.0 (`6.0.3` Windows, `5.9.3` CachyOS Linux; also listed as an optional `devDependency` for building from source when desktop VS Code declarations are unavailable). Local `package.json` and `lib/typescript.js` license headers were reviewed. Only the compiler API is used at build time.
- [VS Code](https://github.com/microsoft/vscode) · `vscode.d.ts` from installed desktop builds (`1.151.1` Windows, `1.107.0` CachyOS Linux; or optional `@types/vscode` `devDependency`, MIT) carries the Microsoft MIT notice and is read only for type checking. The [Extension API](https://code.visualstudio.com/api/references/vscode-api) is a behavioral reference. The VS Code desktop application is subject to its own license.
- [Node.js](https://nodejs.org/) (`26.15.1` Windows, `22.24.0` CachyOS Linux) and [Python](https://www.python.org/) (`3.13` Windows, `3.14` CachyOS Linux) standard libraries are used as local build, test, and packaging tools. At runtime, CodeChan uses only the Node runtime/APIs provided by VS Code and the audio player already present in the operating system. No external player or shell tool is installed or redistributed.

A [separate notice](ASSET_LICENSE.md) applies to the default bundled assets.
Windows Enter output uses the operating system's WinMM library. Microsoft's [waveOutWrite](https://learn.microsoft.com/en-us/windows/win32/api/mmeapi/nf-mmeapi-waveoutwrite) and [WAVEHDR](https://learn.microsoft.com/en-us/windows/win32/api/mmeapi/ns-mmeapi-wavehdr) pages are API references. No external source code or binaries are included.

---

# Üçüncü taraf bildirimleri · 1.1.0

**Dil:** [English](#third-party-notices--110) · **Türkçe**

Doğrudan çalışma zamanı (runtime) npm bağımlılığı, gömülü üçüncü taraf kodu veya üçüncü taraf sanat varlığı yok. Aşağıdaki araç ve başvurulardan kod kopyalanmadı. Hiçbiri VSIX ile dağıtılmaz.

- [TypeScript](https://github.com/microsoft/TypeScript) · Microsoft, Apache-2.0 (`6.0.3` Windows, `5.9.3` CachyOS Linux; masaüstü VS Code derleyicisi bulunmayan ortamlar için isteğe bağlı `devDependency` olarak da tanımlıdır). Yerel `package.json` ve `lib/typescript.js` lisans başlığı denetlendi. Yalnız derleme sırasında derleyici API'si kullanılır.
- [VS Code](https://github.com/microsoft/vscode) · Kurulu Desktop sürümlerinden (`1.151.1` Windows, `1.107.0` CachyOS Linux; veya isteğe bağlı `@types/vscode` `devDependency`, MIT) `vscode.d.ts` başlığında Microsoft MIT bildirimi var. Yalnız tip denetimi için okunur. [Extension API](https://code.visualstudio.com/api/references/vscode-api) davranış başvurusudur. Desktop uygulaması kendi lisansına tabidir.
- [Node.js](https://nodejs.org/) (`26.15.1` Windows, `22.24.0` CachyOS Linux) ile [Python](https://www.python.org/) (`3.13` Windows, `3.14` CachyOS Linux) standart kitaplıkları yerel derleme, test ve paket araçlarıdır. Çalışırken VS Code'un sunduğu Node çalışma zamanı/API'leri ve işletim sisteminde zaten bulunan ses oynatıcısı çağrılır. Oynatıcı veya harici kabuk aracı kurulmaz ya da yeniden dağıtılmaz.

Varsayılan varlıklar için [ayrı bildirim](ASSET_LICENSE.md) geçerlidir.
Windows Enter çıkışı sistemdeki WinMM kitaplığını kullanır. Microsoft [waveOutWrite](https://learn.microsoft.com/en-us/windows/win32/api/mmeapi/nf-mmeapi-waveoutwrite) ve [WAVEHDR](https://learn.microsoft.com/en-us/windows/win32/api/mmeapi/ns-mmeapi-wavehdr) belgeleri API başvurularıdır. Harici kaynak kod veya ikili dosya eklenmedi.
