# CodeChan

[GitHub](https://github.com/KawaiiSource/CodeChan) · [Sorun bildir](https://github.com/KawaiiSource/CodeChan/issues) · [Marketplace](https://marketplace.visualstudio.com/items?itemName=kawaiisource.codechan-effects)

**Dil:** [English](https://github.com/KawaiiSource/CodeChan/blob/HEAD/README.md) · **Türkçe**

Kod yazarken küçük bir tezahürat iyi gelir. Enter'a basınca renkli **`YATTA!`**, build geçince konfetili **`BUILD SUCCESS!`**, takılınca neşeli **`NANI?!`** — masaüstü VS Code için hafif ve çevrimdışı geri bildirim.

## ✨ Neler Yapar?

| An | Varsayılan Tepki |
|---|---|
| 👋 Açılış | Kısa selamlama + `WELCOME!` |
| ⏎ Enter | Örtüşen ses + her yeni satırda renkli `YATTA!` |
| 🛠️ Build başlangıcı | Hafif başlangıç sesi + `BUILDING…` |
| 🎉 Build başarısı | Kutlama sesi + konfetili `BUILD SUCCESS!` |
| 💥 Build hatası | Eğlenceli uyarı + pembe vurgulu `NANI?! / BUILD FAILED` |

*İsteğe bağlı `build.cancelled` varsayılan kapalıdır (önizlemede denenebilir). Güvenilir yerel PowerShell, Fish, Bash ve Zsh oturumlarında kabuk profilinizi değiştirmeden çalışan isteğe bağlı terminal sürprizleri de açıktır.*

## 🚀 Hızlı Kurulum

1. Extensions içinde `CodeChan Effects` (`kawaiisource.codechan-effects`) arayın veya VSIX kullanın. Masaüstü **VS Code 1.99+** → **Extensions** → `...` → **Install from VSIX…** ile `codechan-effects-1.1.2.vsix` dosyasını kurun.
2. Düzenlenebilir bir dosya açıp **CodeChan: Preview Effect** → `build.succeeded` çalıştırın.
3. Hazır komutlar: **CodeChan: Toggle Mute** ve **CodeChan: Open Settings**.

## 🎨 Kişiselleştirme ve Gizlilik

- Rozet metinlerini, renkleri, süreleri, konfetiyi veya yerel PCM16 `.wav` dosyalarınızı Kullanıcı Ayarları'ndan değiştirin; değişiklikler anında uygulanır.
- Ses ve görselleri ayrı kapatabilir, sabit rozetler için `codechan.reducedMotion` açabilirsiniz.
- **Çevrimdışı ve gizli:** hesap, telemetri veya ağ çağrısı yoktur. Ayarlar `application` kapsamındadır; güvenilmeyen çalışma alanları ses yolu veya sürpriz ayarını değiştiremez. Standart dekorasyonlar kullanılır; kodunuza yazılmaz ve Enter kısayolu ezilmez.

## 📚 Rehberler ve Kapsam

- **Doğrulanan ortam:** Linux masaüstü (`1.1.0` · `CachyOS / Arch Linux`, `VS Code 1.99.0` alt sınırı ve `1.107.0`, `Fish 4.9.3`, `Bash 5.3.20`, `Zsh 5.9.2`: VSIX kurulumu, aktivasyon, Enter/build efektleri, POSIX terminal entegrasyonları ve manuel Fish/görsel/ses doğrulaması) ile Windows (`1.1.2` derlemesi, otomatik testler ve PowerShell 7.7.0 ile Windows PowerShell 5.1 modül testleri). macOS, VS Code Web ve uzak çalışma alanları doğrulanmadı.
- **Rehberler:** [Ayarlar ve JSON](https://github.com/KawaiiSource/CodeChan/blob/HEAD/docs/tr/SETTINGS.md) · [Teknik Açıklama](https://github.com/KawaiiSource/CodeChan/blob/HEAD/docs/tr/TECHNICAL.md) · [Ses ve Sorun Giderme](https://github.com/KawaiiSource/CodeChan/blob/HEAD/docs/tr/TROUBLESHOOTING.md) · [Kaynaktan Üretim](https://github.com/KawaiiSource/CodeChan/blob/HEAD/docs/tr/DEVELOPMENT.md)
- Çevrimdışı rehberler kurulu uzantının `kawaiisource.codechan-effects-1.1.2/docs/` klasöründedir.

---

[MIT Lisansı](https://github.com/KawaiiSource/CodeChan/blob/HEAD/LICENSE) · [Varlık Lisansı](https://github.com/KawaiiSource/CodeChan/blob/HEAD/ASSET_LICENSE.md) · [Üçüncü Taraf Bildirimleri](https://github.com/KawaiiSource/CodeChan/blob/HEAD/THIRD_PARTY_NOTICES.md) · [Sürüm Notları](https://github.com/KawaiiSource/CodeChan/blob/HEAD/CHANGELOG.md)
