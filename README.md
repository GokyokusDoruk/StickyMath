# Sticky Math

Tarayıcıda oynanan matematik aksiyon oyunu. Sayılar defter sayfasında çöp adamı kovalar; işlem kalemleriyle onları **sıfıra** indirirsin.

## Kontroller

| | Bilgisayar | Telefon |
|---|---|---|
| Yürü | Yön tuşları / WASD | Ekranın sol yarısı (joystick) |
| Nişan + ateş | Fare (basılı tut) / Space | Ekranın sağ yarısı: dokun = en yakın düşman, sürükle = o yöne |
| Silah seç | 1–3, Q/E, tekerlek, kartlar | Kartlara dokun |
| Hesap makinesi at | F ya da sağ tık (basılı tut = uzağa) | Sağ alttaki hesap makinesi butonu |
| Atılma (yetenek) | Shift | Sağ alttaki atılma butonu |
| Mola | Esc / P | II butonu |

## Silahlar

- `−n`, `+n`: sınırsız. Doğru yöne vuruş sıfırı geçmez, sıfırda durur.
- `÷n`: sayıyı böler (kalan atılır).
- `÷` 5 mermiyle başlar, her 20 saniyede 1 mermi dolar.
- Seviye 1'de `−1 +1 ÷2`. Her geliştirme 1 artırır, her silah 30 seviyeye kadar. Kalemlerin nadirlik gücü bunun üstüne eklenir.

## Özel düşmanlar

- **Sıfır tuzağı** (`0`): zarar vermez, kalabalığın arasında dolaşır. `+`/`−` değerse uyanıp düşmana dönüşür; `÷` etkisizdir. Dalga bitince kendiliğinden gider.
- **Mutlak değer** (`|−6|`): iki dikey çizgi zırhtır. Her vuruş bir parça kırar; zırh bitince sayı `|−6| = 6` olur.
- **Üslü sayı** (`2³`, `3²`): ilk vuruşta açılır ve değeri kadar küçük sayıya bölünür (en fazla 9 parça, toplam korunur).
- **Şifacı** (`+1` rozeti): 3 saniyede bir aurasındaki diğer sayıları 1 büyütür. Oyuncudan uzak durur.
- **± Değişken sayı**: 2 saniye artı, 2 saniye eksi olur (`+5` → `−5` → `+5`…). Halka işaret değişimine kalan süreyi gösterir; doğru silahı o anki işarete göre seç. 2. bölümden itibaren çıkar.
- **Büyüyen sayı** (dışa oklar): bekledikçe sıfırdan uzaklaşır; önce 1,4 saniyede bir, zamanla saniyede 2 kez büyür. 2. bölümün sonundan itibaren çıkar.
- **Kahve lekeli**: leke 10 saniyede yavaş yavaş kurur; kuruyana kadar sayı görünmez ama vurulabilir.
- **Kesirli sayı** (`3/4`): − ve + payı vurur, pay 0 olunca ölür. ÷ paydayı böler; payda 1 olursa düz sayıya döner, 0 olursa **TANIMSIZ** olur: oyuncuya koşar, durur, 2 saniye sonra patlar (130 px içindeki oyuncuya hasar, sayılara sıfıra yaklaşma). Tanımsız sayı vurulamaz. Bölüm 12'den itibaren.
- **Faktöriyel** (`3!`): ilk vuruşta değerine açılır (`3! = 6`), o vuruş hasar vermez. En fazla `4!`. Bölüm 14'ten itibaren.

Yeni türler bölümler ilerledikçe açılır (kahve 1. bölümün sonundan, şifacı 4.–5. bölümden itibaren).

## Harita

- Harita **sonsuz**: kamera oyuncuyu takip eder, yürüdükçe defter sayfası uzar. Yeni bölgelere cetvel, pergel ve zımba serpiştirilir.
- Kalem yalnızca **ekranda görünen** sayılara değer. Ekran dışındaki sayılar ve eşyalar kenarda okla gösterilir.
- Tek bölümler **çizgili**, çift bölümler **kareli** defter.
- **Cetvel**: dik durur. Önünden (aşağısından) geçince 1,35 sn sallanır, sonra sana doğru devrilir; altında kalırsan dışarı itilir ve hasar alırsın. Devrilen cetvel duvar olur: oyuncu, düşman ve boss geçemez.
- **Pergel** (2. bölümden itibaren): halkasında 10 saniye durursan (çıkınca dolum geri akar) pergel dönerek bir çember çizer. 8 saniye boyunca çemberdeki sayılar her saniye 5 sıfıra yaklaşır. Sonra 15 saniye dinlenir.
- **Zımba**: yanından geçince 4'ten geri sayar, sonra çat diye iner ve geniş bir alandaki sayıları birbirine zımbalar. Zımbalı sayılar tek sıra hâlinde, %50 yavaş birlikte yürür. 20 saniye sonra yeniden kullanılır.

## Çanta, eşyalar ve Kantin

Kalem kutusunda dört yuva var: **Ayakkabı · Silgi · Kalem · Hesap makinesi**; altında mantar panoda **3 yapışkan not** yuvası. Kuşanılan eşyalar kayda yazılır; oyuna hep son kuşanılanlarla girilir. Bölüm seçince önce **Çanta** açılır (ana menüden ve bölüm ekranından da açılır). Çanta kategorilere ayrılır (sekmeler), her eşya tek tek durur: **Kuşan / Çıkar / Sat**. Satış fiyatı taban fiyatın %30'u; kuşanılan eşya satılamaz.

### Nadirlik

Her eşya tipi 7 nadirliğin hepsinde çıkabilir; nadirlik arttıkça etki büyür (çarpan).

| Nadirlik | Şans | Etki çarpanı | Taban fiyat | Kantin fiyatı (+%20) |
|---|---|---|---|---|
| Dandik | %31,6 | ×0,6 | 15 | 18 |
| Sıradan | %25,3 | ×0,8 | 30 | 36 |
| Sıradışı | %19,0 | ×1 | 60 | 72 |
| Nadir | %12,7 | ×1,25 | 120 | 144 |
| Epik | %6,3 | ×1,5 | 250 | 300 |
| Efsanevi | %3,8 | ×1,8 | 500 | 600 |
| Mitik | %1,3 | ×2,2 | 1000 | 1200 |

Kalemlerde nadirlik − ve + gücüne +0/+0/+1/+1/+2/+3/+4, ÷ bölenine +0/+0/+0/+1/+1/+1/+2 ekler.

### Ayakkabılar (Sıradışı değerleri)
- **Spor ayakkabı**: +%15 hız.
- **Kösele ayakkabı**: +%6 hız, +%1 eşya düşme şansı.
- **Bot**: +%3 hız, %5 az hasar.

### Silgiler (Sıradışı değerleri)
- **Hamur silgi**: hasar aldıkça şişer. Darbe başına %6 → %9 → %12 → %15 → %18 az hasar; 5. darbeden sonra eski boyuna döner (3. darbedeki değeri beyaz silgiye eşittir).
- **Beyaz silgi**: %12 az hasar.
- **Kauçuk silgi**: %16,8 az hasar ama −%10 hız. Yerde sürüklenir, arkasında yıpranmış kağıt izi bırakır.

Toplam hasar azaltma en fazla %60.

### Kalemler
- **Kurşun kalem**: normal saldırı, normal hız. Herkese bir Sıradan kurşun kalem verilir; kalem yuvası boşsa temel kurşun kalemle oynanır.
- **Uçlu kalem 0.5**: güç ×0,6, atış 1,8 kat hızlı, itme yarıya iner.
- **Uçlu kalem 0.7**: güç ×1,5, atış 1,5 kat yavaş, itme ×1,3.
- **Tükenmez kalem**: vurduğu sayıyı 3 sn yarı hıza düşürür.
- **Dolma kalem**: mürekkep atar; çarptığı yere 5 sn duran leke bırakır. Lekedeki sayılar her saniye kalemin gücü kadar sıfıra yaklaşır.
- **Fosforlu kalem**: renkli atışlar; çarptığı sayıyı o renge boyar, boyalı sayı artık 2× hasar alır (÷ iki kez böler).
- **Fırça uçlu kalem**: boya sıçratarak vurur; vurduğu sayının etrafındaki (≈95 px) sayılara hasarın %50'sini verir. Boss'a ve zırhlı/üslü sayılara sıçramaz.

### Eşya düşmesi
- Her öldürmede %3 (+ kösele ayakkabı bonusu). Kombolar ve bosslar **kesin 1 eşya** düşürür.
- Tip eşit şansla, nadirlik yukarıdaki tabloyla seçilir. Düşen eşya kendi görseliyle, nadirlik renginde parlayarak görünür; alınınca çantaya girer.

### Kantin
- Gerçek saate göre **her 10 dakikada** vitrin değişir: 1 ayakkabı, 1 silgi, 1 kalem, 1 hesap makinesi, 1 yapışkan not. Nadirlik aynı tabloyla gelir; her biri o 10 dakikada bir kez alınabilir.
- Para bölüm bitirerek kazanılır; fazlalar çantadan satılır.
- Yetenek ağacı da Kantin'de parayla sıfırlanır: 200 × (sıfırlama sayısı + 1).

### Yapışkan notlar ve hesap makinesi

- **Notlar** (3 yuva, aynı tür iki kez takılabilir; Sıradışı değerleri): XP notu +%6 XP · Boss notu bosslara +%6 hasar · Para notu +%8 para · Can notu dalga sonunda +4 can · Mermi notu ÷ dolumu %8 hızlı · Kombo notu tek/çift kombosu 1 öldürme kısa (Efsanevi ve üstünde 2).
- **Hesap makinesi** bomba gibi atılır: kısa basınca yakına, basılı tuttukça (en fazla 1 sn) uzağa düşer. Patlama alanındaki bütün sayılar sıfıra yaklaşır; oyuncuya zarar vermez.

| Model | Güç (Sıradışı) | Yarıçap | Bekleme |
|---|---|---|---|
| Cep | 20 | 150 | 20 sn |
| Bilimsel | 12, önce ÷2 | 140 | 24 sn |
| Grafik | 32 | 190 | 32 sn |

### Birleştirme ve setler

- Aynı tip ve nadirlikte **5 eşya → 1 üst nadirlik**. Mitik birleştirilemez, kuşanılmış eşya birleştirmeye girmez.
- **İsimli setler** (ayakkabı + silgi + kalem, nadirlik fark etmez): Sınav (Bot · Beyaz · 0.7), Koşu (Spor · Hamur · 0.5), Mürekkep (Bot · Kauçuk · Dolma), Ressam (Spor · Beyaz · Fırça uçlu), Fosforlu (Kösele · Beyaz · Fosforlu), Tükenmez (Kösele · Hamur · Tükenmez). Bonuslar çanta ekranında yazar.

Eski sürümlerdeki eşyalar paraya çevrildi.

## Dalga süresi

- Boss olmayan dalgaların süresi var: zorluğa göre 30 saniyeden 10 saniyeye iner.
- Süre bitince yeni dalga hemen başlar; eski dalganın kalan sayıları (ve henüz doğmamışları) 2× hızlanır.
- Boss dalgalarında süre yok.

## Eşyalar ve tek/çift kombosu

- Düşen eşya kendi el çizimi görseliyle ve adıyla görünür; etrafı nadirlik renginde parlar, nadirlik arttıkça ışık sütunu uzar (epik/efsanevide kıvılcımlar). Eşyalar düştükleri yerde kalır, kaybolmaz; gidip almak gerekir. Alınan eşya envantere gider.
- Her öldürmede %3 eşya düşme şansı. Kombolar ve bosslar **kesin 1 eşya** düşürür (ikiz bosslarda sonuncusu ölünce 1 tane). Kombo/boss düşüşü %3'ten bağımsızdır.
- Hangi eşyanın düşeceği: aynı nadirlikteki her kalem ve eşya **eşit** şansla düşer; şans yalnızca nadirliğe göre azalır.
- Üst üste 10 tek ya da 10 çift sayı öldürürsen sonuncusundan kesin bir eşya düşer (altın halkalı) (nadirlik aynı tablodan). 3. öldürmeden sonra oyuncunun üstünde `7 tek kaldı` yazar; kombo bozulursa yazı ve ödül gider. Normal %3 şans bundan etkilenmez. Boss ve üslü sayı parçaları komboya sayılmaz.
- **Asal sayı kombosu**: üst üste 2 pozitif asal sayı öldürünce oyuncunun üstünde `Asal sayı kombosu` yazar. Kombo sürdükçe sonraki her asal sayıdan %100 eşya düşer. Asal olmayan (negatif, 0, 1 dahil) bir öldürme komboyu bozar. Sayının başlangıç değerine bakılır.

## XP ve seviye

Ölen sayılar mor XP damlası bırakır. XP barı dolunca seviye atlarsın ve bir silahı geliştirirsin (+10 can). **Seviye, XP ve silah geliştirmeleri kalıcıdır**: kayda yazılır ve bölümden bölüme taşınır; oyuna her zaman son seviyenle girersin. Seçilmemiş bir yükseltme varsa bölüme girince hemen sorulur.

## Dünyalar, bölümler ve bosslar

- **10 dünya × 10 bölüm = 100 bölüm**, her bölümde 10 dalga. 5. ve 10. dalgalar silgi bossu (boss dalgalarında süre yok). Bölüm seçme ekranında üstte dünya sekmeleri, altında o dünyanın 10 bölümü var; bölümler sırayla açılır.
- Her dünyanın **kendi kâğıdı ve rengi** vardır, öne çıkan düşman türü ve harita nesneleri farklıdır:

| Dünya | Kâğıt | Öne çıkan |
|---|---|---|
| 1 Çizgili Sayfa | çizgili defter | temel düşmanlar |
| 2 Kareli Sayfa | kareli defter | kahve lekeli, ± değişken |
| 3 Mutlak Vadi | noktalı defter | mutlak değer |
| 4 Üs Ormanı | sarı bloknot | üslü sayılar |
| 5 Şifacı Kampı | düz kâğıt | şifacılar |
| 6 Değişken Çarşısı | kareli defter | ± değişken, büyüyen |
| 7 Tuzak Bahçesi | noktalı defter | çok sıfır tuzağı |
| 8 Cetvel Çölü | sarı bloknot | bol cetvel |
| 9 Zımba Fabrikası | düz kâğıt | bol zımba ve pergel |
| 10 Silgi Kalesi | çizgili defter | hepsi karışık |

- Dünyadaki 10 bölümün her birinin ayrı bir çarpanı da var, böylece 100 bölümün hepsi farklıdır: 1 Isınma, 2 Kalabalık, 3 Hızlı sayılar, 4 Dev sayılar, 5 Dar süre, 6 Cetvel yağmuru, 7 Özel ordu, 8 Sert çarpışma, 9 Sık doğuş, 10 **Dünya finali**.
- Her dünyanın finali (10. bölüm, 10. dalga) kendi bossuyla biter ve %40 daha sağlamdır (liste aşağıda); **100. bölümün sonunda Dev Silgi**.
- Zorluk: ilk 20 bölüm eski eğriyle aynı gider, sonra 100. bölüme kadar yarı hızla yükselir. Her şey ayrıca %20 zorlaştırılmıştır (`DIFF = 1.2`) ve dalgadaki düşman sayısı ×1,5'tir (en fazla 40).
- Her seviye +3 en fazla can verir (kalıcı).
- Vurulan sayının geri itilmesi toplamda yaklaşık %51 azaltıldı (%35, sonra %25).
- **Boss karakterleri**: her boss çıkarken bir söz söyler ve özelliği ekranda yazar. Canı yarıya inince **öfkelenir**: %30 hızlanır, bekleme süreleri %25 kısalır.

| Boss | Özelliği |
|---|---|
| Şişko Silgi | yeri sarsar: yerde kırmızı halka belirir, içindeyken darbe yersin |
| Şapkalı Silgi | şapkasından sayı çıkarır |
| Koşucu Silgi | kayarak gelir, arkasında yangın bırakır |
| Öğretmen Silgi | hesap makinesiyle soru sorar |
| Zombi Silgi | kendini onarır, sayı doğurur |
| Ninja Silgi | ışınlanır, kırıntı fırlatır |
| Hayalet Silgi | görünmez olur, mavi ateş topları atar |
| İkiz Silgiler | biri ateş atar, öbürü boynuzlarıyla hücum eder |
| Kral Silgi | sayı çağırır, atılır, yeri sarsar |
| Boğa Silgi | boynuzlarıyla hücum eder; çok sert vurur ama sonra 1,5 sn sersemler |
| Alev Silgi | kayarak gelir, arkasında yangın bırakır ve ateş topları atar |
| Ejder Silgi | ateş topları yağdırır (yelpaze hâlinde) |
| Dev Silgi | hepsini yapar |

- **Yangın**: yerdeki alevlere ya da ateş toplarına dokunan oyuncu yanar; birkaç saniye can kaybetmeye devam eder (zırhla azalır). Yangınlar birkaç saniyede söner.
- 5. ve 10. dalga bossları her bölümde farklı ikili olacak şekilde seçilir. Dünya finalleri: Şişko, Alev, Koşucu, Boğa, Zombi, Ninja, Ejder, İkiz, Kral, Dev.
- Bosslarda ÷ zırhı: tek ÷ vuruşu başlangıç değerinin en fazla %12'sini götürür.
- Bölümü ilk kez geçmek +1 yetenek puanı verir (yetenek ağacında harcanır). Para bölüm numarasıyla artar (25 + 5×bölüm); ölünce geçilen dalga oranında verilir. İlerleme `localStorage`'da (`sm_save_v1`).

## Yetenek ağacı

Defter sayfasına kalemle çizilmiş üç dal: **Kalem** (keskin uç, çift vuruş, yedek mermi, hızlı dolum, boss kırıcı; imza: kırmızı kalem), **Kapak** (can, hız, zırh, yangın direnci; imza: atılma), **Çanta** (XP mıknatısı, eşya şansı, harçlık, harita ustası; imza: kopya kâğıdı). Kademe maliyeti 1-1-2-2-3, imza 5 puan, toplam 107 puan. Puan bölümleri ilk kez geçmekten, günlük meydan okumadan ve bazı başarımlardan gelir. Ayrıntılı tablo: [docs/yetenek-ve-yenilikler.md](docs/yetenek-ve-yenilikler.md).

## Modlar ve başarımlar

- **Sonsuz mod**: dalgalar bitmez, sayılar yavaş yavaş çoğalır ve hızlanır, her 10. dalga boss. Skor ve en uzun dalga kaydedilir. Yetenek puanı vermez, eşya düşme şansı %50 düşük.
- **Günlük**: tarihten üretilen bölüm ve günün kuralı (Kahve, Asal, Bölme, Cetvel yağmuru, Hızlı sayılar, Kesir). Günde bir kez geçince +1 yetenek puanı ve para; rekor yalnızca cihazda.
- **Başarımlar**: 33 başarım; ödül para, eşya ya da (8 tanesinde) yetenek puanı. Kazanınca ekranda not çıkar.

## Yayın

Cloudflare Pages `main` dalını `stickymath.dorukplays.com` adresine yayınlar. Diğer dallar için önizleme adresi: `https://<dal-adı>.stickymath.pages.dev`.

Yerelde denemek için:

```
python -m http.server 8765
```

`?nointro` açılış animasyonunu atlar, `?debug` test için `window.__sm` kancasını açar.

Her yayında `index.html` içindeki `game.js?v=N` ve `style.css?v=N` numarasını bir artır; `_headers` da tarayıcıların dosyaları her açılışta yeniden kontrol etmesini sağlar.
