# Kaynaktan Üretim

**Dil:** [English](../DEVELOPMENT.md) · **Türkçe** · [README'ye dön](../../README.tr.md)

CodeChan **sıfır npm çalışma zamanı bağımlılığına** sahiptir; masaüstü VS Code ile gelen TypeScript derleyicisi ve API bildirimleri ile Node.js ve Python standart kitaplıklarını kullanarak doğrudan derlenir.

---

## Doğrulanan Araç Zinciri

`1.1.0` için **CachyOS (Arch Linux)** üzerinde test edildi:

- **VS Code:** `1.107.0` (`/opt/visual-studio-code/resources/app`, `TypeScript 5.9.3` ve `out/vscode-dts/vscode.d.ts` kaynağı)
- **Node.js:** `22.24.0`
- **Python:** `3.14.8`
- **Kabuklar:** `Fish 4.9.3`, `Bash 5.3.20`, `Zsh 5.9.2`

**Windows** doğrulaması (`1.1.2`):

- **VS Code:** `1.151.1` (`TypeScript 6.0.3` ve `out/vscode-dts/vscode.d.ts` kaynağı)
- **Node.js:** `26.15.1`
- **Python:** `3.13.15`
- **PowerShell:** `7.7.0` + Windows PowerShell `5.1` (5.1 yalnızca test sürecinde `RemoteSigned` kullanır)

> Her VS Code dağıtımı `extensions/node_modules/typescript` ve `out/vscode-dts/vscode.d.ts` dosyalarını içermeyebilir. Otomatik algılama kurulumunuzu bulamazsa ya `VSCODE_APP` değişkenini her ikisini de barındıran `resources/app` (macOS'ta `Contents/Resources/app`) klasörüne yönlendirin ya da yalnızca derleme zamanı `devDependencies` (`typescript` ve `@types/vscode`) paketlerini kurmak için `npm install` çalıştırın. Çalışma zamanı bağımlılığı sıfır kalır ve `node_modules/` hiçbir zaman VSIX'e paketlenmez.

---

## Derleme, Test ve Paketleme

Masaüstü VS Code TypeScript ve `vscode.d.ts` içeriyorsa `npm install` gerekmez (aksi halde `devDependencies` için bir kez `npm install` çalıştırın). [Proje](https://github.com/KawaiiSource/CodeChan) kökünde:

### PowerShell (Windows)

```powershell
$env:VSCODE_APP = 'C:/path/to/VS Code/resources/app'
node scripts/build.cjs
node --test test/*.test.cjs
python scripts/package.py
```

### Fish / Bash / Zsh (Linux ve macOS)

```bash
export VSCODE_APP='/opt/visual-studio-code/resources/app' # otomatik bulunmazsa isteğe bağlı
node scripts/build.cjs
node --test test/*.test.cjs
python3 scripts/package.py
```

Her adımın görevi:

- `node scripts/build.cjs` (veya `npm run build`) — `src/*.ts` kaynaklarını (POSIX terminal yardımcısı `src/shell-eggs.ts` dahil) katı TypeScript ayarlarıyla (`tsconfig.json`) ve masaüstü VS Code `vscode.d.ts` ya da `@types/vscode` ile `out/*.js` içine derler.
- `node --test test/*.test.cjs` (veya `pretest` derlemesini otomatik çalıştıran `npm test`) — Tüm birim, regresyon, ses karıştırıcı, görsel yaşam döngüsü, PowerShell/POSIX kabuk entegrasyonu ve belge bütünlüğü testlerini çalıştırır.
- `python scripts/package.py` — Derleme ve testleri tekrarlar, `[Content_Types].xml` ve `extension.vsixmanifest` üretir, **yalnız** izin listesindeki dosyaları `codechan-effects-1.1.2.vsix` içine paketler, ZIP ve bayt eşitliğini doğrular ve SHA256 özetini yazdırır.

---

## Paket Seslerini Yeniden Üretme

`assets/` altındaki altı `.wav` dosyasının tamamı `scripts/sounds.cjs` tarafından deterministik biçimde (mono 24 kHz PCM16) sentezlenir:

```bash
node scripts/sounds.cjs
```

Otomatik testler her paket `.wav` dosyasının `scripts/sounds.cjs` çıktısıyla bayt bayt eşleştiğini doğrular.

---

## Proje Yapısı

```text
CodeChan/
├── assets/                   # 6 özgün sentezlenmiş PCM16 WAV dosyası
├── docs/                     # İngilizce ve Türkçe rehberler (docs/tr/)
├── modules/CodeChanEggs/     # Oturum kapsamlı PowerShell modülü
├── scripts/
│   ├── build.cjs             # Sıfır bağımlılıklı TypeScript derleyicisi
│   ├── package.py            # İzin listeli VSIX paketleyici ve doğrulayıcı
│   └── sounds.cjs            # Deterministik WAV sentezleyici
├── src/                      # Uzantı TypeScript kaynakları (POSIX yardımcısı dahil)
├── test/                     # Node test paketleri (*.test.cjs)
├── package.json              # Uzantı manifesti ve ayar şeması
├── tsconfig.json             # TypeScript derleyici ayarları
├── README.md                 # İngilizce genel bakış (VS Code Details + GitHub)
├── README.tr.md              # Türkçe genel bakış
├── CHANGELOG.md              # Sürüm geçmişi
├── LICENSE                   # MIT lisansı
├── ASSET_LICENSE.md          # Paket varlık kökeni ve lisansı
└── THIRD_PARTY_NOTICES.md    # Araç zinciri ve API başvuru bildirimleri
```
