# Teknik Açıklama

**Dil:** [English](../TECHNICAL.md) · **Türkçe** · [README'ye dön](../../README.tr.md)

Bu belge CodeChan'ın olayları nasıl algıladığını, görselleri nasıl çizdiğini, sesleri nasıl karıştırdığını ve isteğe bağlı terminal sürprizlerini editör ve kabuk güvenliğini bozmadan nasıl yalıttığını açıklar.

---

## Açılış Algılama (`startup`)

- CodeChan `onStartupFinished` olayıyla etkinleşir (ilk olarak **CodeChan: Preview Effect** gibi bir komut çalıştırılırsa o da etkinleştirebilir).
- Son selamlama zamanı VS Code `globalState` (profil alanı) içinde saklanır. `startup.cooldownMs` (varsayılan `10000` ms) içindeki hızlı yeniden yüklemeler ve yakın açılan pencereler bastırılır.
- Eşzamanlı açılan pencereler veya geç extension host yeniden başlatmaları yine de selamlama üretebilir.

---

## Enter Algılama ve Rozet Yaşam Döngüsü

### Enter Nasıl Algılanır?

- Enter tuşuna **kısayol atanmaz**. Doğal otomatik girinti, snippet, IntelliSense onayı, biçimlendirme ve geri alma geçmişi olduğu gibi korunur.
- Düzenlenebilir `file` ve `untitled` belgelerinde tek boş imleç konumuna eklenen satır sonu ve girinti incelenir (en fazla 512 karakter). Süslü parantezler arasında satır açma ve önceki Enter’ın otomatik girintisini temizleme de tanınır. Metin değişikliği içermeyen belge durumu bildirimi imleç kontrolünü iptal etmez.
- Aday düzenleme, **250 ms** içinde aynı belge sürümünde `onDidChangeTextEditorSelection` ile gelen tek boş seçimli beklenen imleç hareketiyle (`Keyboard` veya `undefined` seçim türü) eşleştirilir.
- Seçim türü belirtilmemişse imleç hareket ettiğinde dosyada kaydedilmemiş değişiklik olmalıdır. Daha kısa girinti yalnızca parantezsiz bir komuttan sonra girintili kontrol satırının hizasına dönülürken kabul edilir.
- **Bilinen yaklaşımlar:** Birebir aynı düzenlemeyi yapan bir eklenti veya tek satır sonu yapıştırma da tetikleme oluşturabilir. Çoklu imleç, seçim değiştirme, Undo/Redo ve karmaşık otomatik biçimlendirmede efekt beklenmemelidir. Uzantı hiçbir zaman belge metnine yazmaz.

### Enter Rozet Davranışı

- Her algılanan Enter kendi satırında bağımsız bir rozet oluşturur; eşzamanlı rozet sayısında üst sınır yoktur.
- Varsayılan `1800` ms sürenin ilk `1500` ms bölümünde rozet tam görünür, son `300` ms içinde yumuşak biçimde solar (daha kısa özel sürelerde solma süresi `min(300, durationMs)` olur).
- Her yeni rozet `editor.enter.visual.colors` paletinin sıradaki rengiyle başlar.
- VS Code boş satırdaki otomatik girintiyi silse bile rozet, editörün sekme genişliğine göre ilk hizasını korur. İlk rozetler görünürken önceki bir satıra dönüp tekrar Enter’a basabilirsiniz.
- Rozet açıkken o satırda kod yazmayı sürdürürseniz rozet düzenlenen satırın sonuna taşınır ve süresi sıfırlanmadan kendi ömrünü tamamlar.
- `codechan.reducedMotion` açıkken rozetler süresi dolana kadar sabit ve tam opaklıkta kalır.
- Build sonucu görünürken Enter rozetleri de gösterilmeye devam eder.
- Çok uzun satırlarda satır sonu rozeti yatay görünüm dışına taşabilir. Uygun düzenlenebilir editör yoksa dosya açılmaz ve odak çalınmaz; durum çubuğunda kısa bildirim gösterilir.

---

## Build Görevi İzleme

- CodeChan `vscode.tasks.onDidStartTaskProcess` ve `vscode.tasks.onDidEndTaskProcess` olaylarını dinler.
- Yalnız **ön plan** (`!task.isBackground`) ve `task.group?.id === 'build'` olan görevler izlenir.
- `codechan.build.names` doluysa yalnızca listede tam adı geçen görevler izlenir.
- Çıkış kodu `0` → `build.succeeded`, sıfır dışı tam sayı → `build.failed`, `undefined` veya tam sayı olmayan çıkış → sessiz.
- Her yürütme en fazla bir başlangıç ve bir bitiş olayı üretir; tamamlanan yürütme yeniden açılmaz.
- Eşzamanlı ön plan görevleri ayrı takip edilir; aynı olayın `cooldownMs` süresi (varsayılan `300` ms) içine düşen yakın sonuçlar tekrar aralığı nedeniyle atlanabilir.
- **Sınırlar:** VS Code görev iptali için güvenilir ayrı sinyal vermez; bu nedenle `build.cancelled` varsayılan olarak kapalıdır (önizleme ile denenebilir) ve iptal edilip sıfır dışı kod dönen görev hata olarak görünebilir. Ham terminal komutları, arka plan/watch görevleri ve VS Code Tasks dışındaki derleyiciler izlenmez.

---

## Ses Motoru, Karıştırıcı ve Öncelikler

### Öncelik Tablosu

| Olay | Öncelik |
|---|---:|
| `build.failed` | 100 |
| `build.succeeded` | 90 |
| `build.cancelled` | 80 |
| `build.started` | 70 |
| `startup` | 50 |
| `editor.enter` | 10 |

- Daha yüksek öncelikli ses daha düşük öncelikli sesi keser; Enter dışındaki düşük veya eşit öncelikli olaylar çalan daha yüksek öncelikli sesi bölmez.
- Enter sesi açılış (`startup`) selamlamasını kesebilir ancak build seslerini **asla** kesmez. Herhangi bir build sesi etkin Enter sesini hemen durdurur.
- Ses ve görsel kanalları bağımsızdır: sessize alma veya ses hatası görselleri durdurmaz; görsel hatası sesi durdurmaz.

### Örtüşen Enter Sesi

- Varsayılan `editor.enter.cooldownMs` değeri `0` olduğundan her algılanan Enter hem rozet hem de bağımsız örtüşen bir ses başlatır; hızlı basışlarda önceki sesler kendi sürelerini tamamlar.
- Aynı anda en fazla **128** Enter sesi karıştırılabilir; sınır dolduğunda mevcut sesler bitene kadar yeni sesler atlanır.
- Enter için tek bir sıcak oynatıcı hazırlanır:
  - **Windows:** Windows PowerShell, `Add-Type` ile oturum içi WinMM (`winmm.dll`) çıkışı açar; sesler Node tarafında PCM16 olarak karıştırılır ve yüksek tepe değerleri yumuşatılır (26000 üstünde yumuşak `tanh` sınırlama).
  - **Linux:** Karıştırılmış ham PCM16 (`s16le`) akışı `/usr/bin/paplay` (`--latency-msec=25`) girişine aktarılır.
  - **macOS:** Ölçeklenmiş WAV baytları `/usr/bin/osascript` (JavaScript) üzerinden ayrı `NSSound` örnekleriyle çalınır.
- Sıcak oynatıcı son etkinlikten **30 saniye** sonra, **Toggle Mute** ile, ayar değişiminde veya uzantı kapanışında otomatik sonlandırılır.
- Hızlı Enter seslerini seyrekleştirmek için `codechan.events["editor.enter"].cooldownMs` değerini artırın (örneğin `400`).

---

## İsteğe Bağlı Terminal Sürprizleri

- Güvenilir, yerel (uzak olmayan) masaüstü pencerelerinde `codechan.enabled`, `codechan.visual.enabled` ve `codechan.easterEggs.enabled` açıkken varsayılan olarak etkindir.
- Desteklenen kabuklar: **PowerShell** (`pwsh`), **Fish** (`fish`), **Bash** (`bash`) ve **Zsh** (`zsh`). Linux veya macOS üzerinde Fish, Bash ya da Zsh için PowerShell kurulumu gerekmez.
- Etkinleşmeden sonra geçici bir oturum geçit dizini oluşturulur ve kalıcı olmayan `environmentVariableCollection` üzerinden yalnızca **sonradan açılan** yerel terminaller yapılandırılır:
  - **PowerShell:** Paketle gelen `modules` dizini `PSModulePath` sonuna eklenir.
  - **Fish, Bash ve Zsh (Linux/macOS):** Geçici geçit dizini içinde sahip-salt (`0700`) oturum sarıcıları oluşturur, bu dizini `PATH` değişkeninin **sonuna** ekler ve etkin VS Code penceresiyle sahip-salt (`0600`) yerel Unix soketi üzerinden oturum belirteci (`0600`) ve canlı VS Code terminal süreç kimliği doğrulamasıyla haberleşir; harici bağımlılık olmadan VS Code'un kendi Node çalışma zamanını kullanır.
- Kalıcı kabuk profil dosyaları (`$PROFILE`, `~/.bashrc`, `~/.zshrc`, `~/.config/fish/config.fish` vb.) **asla** değiştirilmez, gizli kabuk kancası eklenmez. Dizin `PATH` sonuna eklendiğinden (ve PowerShell mevcut komutları kontrol ettiğinden) aynı ada sahip kullanıcı alias, fonksiyon, yerleşik komut ve ikili dosyaları her zaman önceliklidir.
- Eşleşmeyen çağrılar veya etkileşimsiz boru hatları sürpriz çalıştırmaz ve normal terminal komutlarının davranışını bozmaz.
- Bu terminallerden başlatılan alt süreçler oturumluk ortam değişkenlerini devralabilir.
- Editör tarafındaki görsel sürpriz için görünür düzenlenebilir bir dosya, `codechan.visual.enabled: true` ve `codechan.reducedMotion: false` (PowerShell oturumlarında ek olarak VS Code Terminal Shell Integration) gerekir.
- `codechan.easterEggs.enabled` (veya `codechan.visual.enabled` / `codechan.enabled`) kapatıldığında geçit dizini, belirteç, soket ve geçici POSIX sarıcıları anında silinir ve efektler durur. Eski ortam değişkenlerini ve belleğe yüklenmiş PowerShell fonksiyonlarını temizlemek için eski terminali kapatıp yenisini açın.
