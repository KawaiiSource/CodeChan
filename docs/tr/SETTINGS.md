# Ayar Referansı

**Dil:** [English](../SETTINGS.md) · **Türkçe** · [README'ye dön](../../README.tr.md)

Tüm CodeChan ayarları VS Code `application` kapsamını (Kullanıcı Ayarları) kullanır. Çalışma alanı `.vscode/settings.json` dosyaları kişisel ses yollarını veya sürpriz anahtarını değiştiremez. Değişiklikler VS Code'u yeniden yüklemeden anında uygulanır.

---

## Örnek Kullanıcı Ayarları (`settings.json`)

```json
{
  "codechan.enabled": true,
  "codechan.audio.enabled": true,
  "codechan.volume": 0.5,
  "codechan.audio.enter.enabled": true,
  "codechan.audio.enter.volume": 0.8,
  "codechan.visual.enabled": true,
  "codechan.reducedMotion": false,
  "codechan.confetti.enabled": true,
  "codechan.confetti.count": 12,
  "codechan.easterEggs.enabled": true,
  "codechan.build.names": [],
  "codechan.events": {
    "editor.enter": {
      "enabled": true,
      "cooldownMs": 0,
      "audio": { "enabled": true, "file": "", "volume": 0.8 },
      "visual": {
        "enabled": true,
        "text": "YATTA!",
        "colors": ["#63D9C6", "#C8A7FF"],
        "durationMs": 1800
      }
    },
    "build.failed": {
      "visual": { "text": "TEKRAR DENE!" }
    }
  }
}
```

- **Kişisel yerel ses:** `audio.file` alanına bilgisayarınızdaki PCM16 `.wav` dosyasının tam yolunu yazın (örneğin `C:/Sounds/pop.wav` veya `/home/me/Sounds/pop.wav`). Güncellemelerde silinmemesi için kişisel dosyaları uzantı klasörü dışında tutun.
- **Hızlı Enter sesini seyrekleştirme:** `codechan.events["editor.enter"].cooldownMs` değerini artırın (örneğin `400`). Görsel rozetler her algılanan Enter'da görünmeyi sürdürür.
- **Sabit görseller:** Hareket veya konfeti olmadan sabit rozetler için `codechan.reducedMotion` ayarını açın.

---

## Genel Ayarlar

| Anahtar | Tür | Varsayılan | Sınır / Kural | Açıklama |
|---|---|---|---|---|
| `codechan.enabled` | boolean | `true` | — | Tüm CodeChan ses, görsel ve sürprizleri için ana anahtar. |
| `codechan.audio.enabled` | boolean | `true` | — | Ses oynatma için genel anahtar. Kapandığında tekil ses ayarlarını bozmadan tüm sesleri susturur; görseller çalışmayı sürdürür. |
| `codechan.volume` | number | `0.5` | `0` – `1` | Ana ses düzeyi. Her ses efektinin kendi düzeyiyle çarpılır. |
| `codechan.visual.enabled` | boolean | `true` | — | Görsel efektler için genel anahtar (sürprizler için de açık olmalıdır). |
| `codechan.reducedMotion` | boolean | `false` | — | Hareketli kayma, solma, konfeti ve dalga animasyonları yerine sabit rozet gösterir. |
| `codechan.confetti.enabled` | boolean | `true` | — | `build.succeeded` rozeti çevresindeki konfeti gliflerini açar/kapatır. |
| `codechan.confetti.count` | integer | `12` | `1` – `32` | Build başarısında gösterilen en fazla konfeti glifi sayısı. |
| `codechan.easterEggs.enabled` | boolean | `true` | — | Güvenilir yerel pencerelerde yeni PowerShell, Fish, Bash ve Zsh terminallerinde oturumluk terminal sürprizi keşfini açar (PowerShell için `PSModulePath`, POSIX kabukları için `PATH` sonuna oturum dizini eklenir). Kabuk profili değiştirilmez. |
| `codechan.build.names` | string[] | `[]` | En çok 64 öğe, her biri 1–128 karakter | `build` grubu içinde izin verilen tam görev adları. Boşsa tüm uygun ön plan build görevleri izlenir. |

---

## Ses Efekti Bazlı Kontroller (Settings UI)

Her ses efekti, VS Code Ayarlar arayüzünde `codechan.volume` ayarının hemen altında birbirinden bağımsız olarak açılıp kapatılabilir ve `0` – `1` aralığında ölçeklenebilir (`codechan.volume` ile çarpılır). Bir sesi kapatmak veya düzeyini `0` yapmak yalnız o sesi susturur; ilgili görsel rozet çalışmayı sürdürür.

| Olay Kimliği | Aç/Kapa Anahtarı (varsayılan `true`) | Ses Düzeyi Anahtarı (`0` – `1`, varsayılan `1`) |
|---|---|---|
| `startup` | `codechan.audio.startup.enabled` | `codechan.audio.startup.volume` |
| `editor.enter` | `codechan.audio.enter.enabled` | `codechan.audio.enter.volume` |
| `build.started` | `codechan.audio.buildStarted.enabled` | `codechan.audio.buildStarted.volume` |
| `build.succeeded` | `codechan.audio.buildSucceeded.enabled` | `codechan.audio.buildSucceeded.volume` |
| `build.failed` | `codechan.audio.buildFailed.enabled` | `codechan.audio.buildFailed.volume` |
| `build.cancelled` | `codechan.audio.buildCancelled.enabled` | `codechan.audio.buildCancelled.volume` |

- **`codechan.events` ile öncelik:** Kullanıcı Ayarları'nda açıkça tanımlanan `codechan.audio.<ses>.enabled` veya `.volume` değeri, `codechan.events.<id>.audio.enabled` / `.volume` değerinden önceliklidir. İlgili Settings UI anahtarı ayarlanmadığında mevcut `codechan.events.<id>.audio.*` JSON yapılandırmaları aynen çalışmayı sürdürür.

---

## Olay Bazlı Ayarlar (`codechan.events`)

`codechan.events` içindeki her olay aynı alan şemasını destekler:

| Alan | Tür | Sınır / Doğrulama | Notlar |
|---|---|---|---|
| `enabled` | boolean | `true` / `false` | İlgili olayı açar veya kapatır. |
| `cooldownMs` | integer | `0` – `60000` | Milisaniye cinsinden en kısa tekrar aralığı. `editor.enter` için **yalnız sesi** sınırlar; her algılanan Enter rozet göstermeyi sürdürür. |
| `audio.enabled` | boolean | `true` / `false` | Bu olay için sesi açar/kapatır. |
| `audio.file` | string | En çok 1024 karakter, kontrol karakteri yok | Yerel PCM16 `.wav` dosyasının tam yolu. Boş `""` değeri paket sesi kullanır. |
| `audio.volume` | number | `0` – `1` | Olay ses çarpanı (etkin düzey = `codechan.volume * event.audio.volume`). |
| `visual.enabled` | boolean | `true` / `false` | Bu olay için görsel geri bildirimi açar/kapatır. |
| `visual.text` | string | 1–64 karakter, kontrol karakteri yok | Rozet metni. Boş veya geçersiz değerde varsayılan metne dönülür. |
| `visual.colors` | string[] | 1–8 adet `#RRGGBB` renk | Rozet ve vurgular için palet. Geçersiz girdiler yok sayılır; liste boş kalırsa varsayılana dönülür. |
| `visual.durationMs` | integer | `100` – `5000` | Görsel ömür süresi (ms). |

---

## Olay Varsayılanları

| Olay Kimliği | `enabled` | `cooldownMs` | `visual.text` | `visual.colors` | `visual.durationMs` |
|---|---:|---:|---|---|---:|
| `startup` | `true` | `10000` | `WELCOME!` | `#63D9C6`, `#FFD79A` | `1500` |
| `editor.enter` | `true` | `0` | `YATTA!` | `#63D9C6`, `#C8A7FF`, `#FFD79A` | `1800` |
| `build.started` | `true` | `300` | `BUILDING…` | `#89BEFF` | `1000` |
| `build.succeeded` | `true` | `300` | `BUILD SUCCESS!` | `#63D9C6`, `#C8A7FF`, `#FFD79A`, `#FF96CA` | `2000` |
| `build.failed` | `true` | `300` | `NANI?! / BUILD FAILED` | `#FF6088`, `#FF9EB2` | `2000` |
| `build.cancelled` | `false` | `300` | `BUILD CANCELLED` | `#AAC1DA` | `1000` |

Tüm olaylarda `audio.enabled: true`, `audio.file: ""`, `audio.volume: 1` ve `visual.enabled: true` varsayılandır.

---

## Doğrulama ve Güvenlik Davranışı

- Sınır dışındaki sayılar geçerli alt/üst sınıra kırpılır (`NaN` ve `Infinity` varsayılana döner).
- Kontrol karakteri içeren veya uzunluk sınırını aşan metinler varsayılana döner.
- Geçersiz ayar değerleri uzantıyı çökertmez.
- Herhangi bir `codechan.*` ayarı değiştiğinde etkin ses durdurulur, açık dekorasyonlar temizlenir, sıcak Enter oynatıcısı yenilenir ve sürpriz oturum geçidi güncellenir.
