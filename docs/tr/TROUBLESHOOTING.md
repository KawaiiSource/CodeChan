# Ses ve Sorun Giderme

**Dil:** [English](../TROUBLESHOOTING.md) · **Türkçe** · [README'ye dön](../../README.tr.md)

---

## Kişisel Yerel Ses Dosyaları (`audio.file`)

Kullanıcı Settings JSON içinde herhangi bir olayın `audio.file` alanına bilgisayarınızdaki tam yolu yazın:

- **Windows örneği:** `C:/Sounds/pop.wav`
- **Linux / macOS örneği:** `/home/me/Sounds/pop.wav`

### Desteklenen WAV Gereksinimleri

- **Biçim:** Sıkıştırılmamış PCM16 (`RIFF` / `WAVE`, ses biçimi `1`, 16-bit)
- **Kanal:** Mono (1 kanal) veya Stereo (2 kanal)
- **Örnekleme Hızı:** `8000` Hz – `96000` Hz
- **Süre:** En çok `5` saniye
- **Dosya Boyutu:** `44` bayt – `2.000.000` bayt (2 MB)

### Güvenlik ve Geri Dönüş Kuralları

- Boş bırakıldığında (`""`) paketle gelen sentezlenmiş ses kullanılır.
- Uzak URL'ler (`http://`, `https://`, `file://`), göreli yollar, UNC ağ yolları (`//server/...`, `\\server\...`), NTFS Alternatif Veri Akışları (`C:/a:x.wav`), kontrol karakterleri, sembolik bağlantılar ve `.wav` dışındaki biçimler reddedilir.
- Özel dosya eksik, okunamaz veya desteklenmiyorsa CodeChan Extension Host günlüğüne oturum başına en çok bir uyarı yazar ve varsayılan paket sesine döner.
- Güncellemelerde silinmemesi için kişisel `.wav` dosyalarınızı uzantı kurulum dizini dışında tutun.

---

## Platform Ses Oynatıcıları ve Doğrulama Durumu

| Masaüstü İşletim Sistemi | Gereken Sistem Oynatıcısı | Doğrulama Durumu |
|---|---|---|
| **Windows** | Windows PowerShell (`powershell.exe`), `Add-Type`, WinMM (`winmm.dll`) ve `System.Media.SoundPlayer` | **Ön sürümde doğrulandı** — Windows üzerinde VS Code 1.151.1 ile test edildi (`1.1.0` fiziksel ses çıkışı tekrar sınanmadı). İlk başlatmada veya ses donanımı uyanırken kısa gecikme olabilir. |
| **Linux** | `/usr/bin/paplay` ve uyumlu PulseAudio / PipeWire ses sunucusu | **CachyOS Linux üzerinde manuel doğrulandı** (`1.1.0` Fish terminal sürprizleri, görsel ve ses efektleri manuel doğrulandı; otomatik/izole testler `VS Code 1.99.0` ve `1.107.0` üzerinde geçti). |
| **macOS** | `/usr/bin/afplay` ve `/usr/bin/osascript` (`AppKit` / `NSSound`) | **Denenmedi** (uygulandı, canlı macOS ortamında doğrulanmadı). |

> CodeChan harici ses yazılımı kurmaz ve sistem genel ses düzeyini değiştirmez. Windows'ta kurum politikası PowerShell `Add-Type` kullanımını engelliyorsa örtüşen Enter sesi çalışmayabilir; görseller etkilenmez.

---

## Sık Karşılaşılan Sorunlar

### Ses Çalmıyor

1. **CodeChan: Toggle Mute** durumunu kontrol edin (sessize alma o pencere oturumuna özeldir).
2. `codechan.enabled`, `codechan.audio.enabled` ve ilgili olayın `enabled` + `audio.enabled` değerlerinin `true` olduğunu doğrulayın.
3. Hem `codechan.volume` hem de olayın `audio.volume` değerinin `0`'dan büyük olduğunu kontrol edin.
4. `audio.file` alanını boşaltın (`""`), birkaç saniye bekleyin (hata sonrası yeniden deneme beklemesi 10 saniyedir) ve **CodeChan: Preview Effect** ile deneyin.
5. **Extension Host** günlüğünü (`Output` → `Extension Host`) kontrol edin — CodeChan oturum başına en çok bir ses uyarısı yazar.
6. Sistem ses oynatıcısı yoksa veya engelliyse görseller normal çalışmayı sürdürür.

### İlk Enter Sesinde Kısa Gecikme (veya Çok Hızlı Basışların Birleşmesi)

- Sıcak Enter oynatıcısı gerektiğinde başlar ve 30 saniye hareketsizlik, sessize alma veya ayar değişiminden sonra kapanır. Soğuk başlangıçta veya ses aygıtı uyanırken ilk seste kısa gecikme olabilir.
- Çok hızlı art arda çalan kısa sesler kulakta doğal olarak birleşebilir. Sesleri seyrekleştirmek için `codechan.events["editor.enter"].cooldownMs` değerini artırın.

### Bazı Düzenlemelerde Enter Rozeti Çıkmıyor

- Doğal editör davranışını korumak için çoklu imleç, seçili metni değiştirme, Undo/Redo, salt okunur / dosya dışı editörler ve karmaşık otomatik biçimlendirme bilinçli olarak atlanır.
- Uzun satırlarda satır sonu rozeti görünüm alanının sağ dışında kalabilir.

### Build Efektleri Tetiklenmiyor

- Görevin `.vscode/tasks.json` içinde `"group": "build"` (veya `"group": { "kind": "build", ... }`) olarak tanımlı bir **ön plan** VS Code görevi olduğundan emin olun.
- Arka plan/watch görevleri (`"isBackground": true`), ham terminal komutları ve VS Code Tasks dışındaki derleyiciler izlenmez.
- `codechan.build.names` boş değilse görevin tam adının listede yer aldığını kontrol edin.

### Terminal Sürprizleri Çalışmıyor

- **Güvenilir** ve **yerel** (uzak olmayan) masaüstü VS Code penceresinde olduğunuzu; `codechan.enabled`, `codechan.visual.enabled` ve `codechan.easterEggs.enabled` ayarlarının hepsinin `true` olduğunu kontrol edin.
- Uzantı etkinleştikten *sonra* **yeni** bir PowerShell, Fish, Bash veya Zsh terminali açın (önceden açık olan terminaller oturum ortamını devralmaz).
- Editör tarafındaki görsel sürpriz ve eşgüdümlü tekrar davranışı için görünür bir dosya ve `codechan.reducedMotion: false` gerekir (PowerShell oturumlarında ek olarak VS Code **Terminal Shell Integration** gerekir; POSIX kabukları yerel oturum soketi üzerinden haberleşir).
- Aynı ada sahip mevcut kullanıcı alias, fonksiyon, yerleşik komut veya `PATH` içinde daha önde bulunan ikili dosyalar (veya PowerShell yürütme/modül yükleme politikaları) CodeChan oturum komutlarından önceliklidir.
- Linux/macOS üzerinde sistemin geçici dizini (`TMPDIR` / `/tmp`) sahip-salt oturum sarıcılarının çalıştırılmasına izin vermelidir.
- `codechan.easterEggs.enabled` kapatıldığında POSIX oturum sarıcıları anında silinir; eski oturum ortam değişkenlerini veya bellekteki PowerShell fonksiyonlarını temizlemek için eski terminali kapatıp yenisini açın.

### Doğrulanmayan Ortamlar

- VS Code Web, uzak çalışma alanları (`vscode.env.remoteName`), `file`/`untitled` dışındaki şemalar ve `1.99.0` öncesi VS Code sürümleri desteklenmez veya doğrulanmadı.

[Sorun bildir](https://github.com/KawaiiSource/CodeChan/issues)
