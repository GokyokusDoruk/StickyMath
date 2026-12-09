# Yetenek ağacı ve yenilikler: tasarım

Bu belge, `yetenek-agaci` dalında yapılan geliştirmenin kararlarını ve sayılarını toplar.

## 1. Yetenek ağacı

Puan, bir bölümü ilk kez geçince (+1), günlük meydan okumayı günde bir kez geçince (+1) ve bazı başarımlardan gelir. Sonsuz mod puan vermez.

Ekran, defter sayfasında kalemle çizilmiş üç daldır. Açılan yetenekte kalem ucu çizgiyi canlı çizer, düğüm dalın rengiyle boyanır. Açılabilecek düğüm kesik çizgili, kilitli düğüm silik kurşun kalem izidir. Sıfırlamada silgi gelip çizgileri siler.

Bir düğüm, dalda kendinden önceki düğümde en az 1 kademe varsa açılır. İmza yetenek, dalın bütün düğümlerinde en az 1 kademe ister.

Kademe maliyeti: 1-1-2-2-3. İmza yetenek: 5 puan.

| Dal | Yetenek | Kademe | Etki (kademe başına) |
|---|---|---|---|
| Kalem | Keskin uç | 5 | − ve + gücü +1 |
| Kalem | Çift vuruş | 5 | %4 şansla vuruş iki kez işler |
| Kalem | Yedek mermi | 3 | ÷ kapasitesi +1 |
| Kalem | Hızlı dolum (yan dal) | 3 | ÷ dolum süresi −2 sn |
| Kalem | Boss kırıcı | 5 | Bosslarda ÷ sınırı +%3 (%12 → %27) |
| Kalem | **Kırmızı kalem** (imza) | 1 | Her 10. atış ekrandaki en büyük sayıyı yarıya böler |
| Kapak | Kalın kapak | 5 | En fazla can +%5 |
| Kapak | Hız | 5 | Hız +%4 |
| Kapak | Zırh | 5 | +%3 az hasar (toplam tavan %60 kalır) |
| Kapak | Yangın direnci | 3 | Yanma süresi ve hasarı −%20 |
| Kapak | **Atılma** (imza) | 1 | Shift ya da ekrandaki buton: kısa atılma, 3 sn bekleme, atılırken hasar almaz |
| Çanta | XP mıknatısı | 3 | XP damlaları +%40 uzaktan çekilir |
| Çanta | Eşya şansı | 5 | +%0,5 eşya düşme şansı |
| Çanta | Harçlık | 5 | +%10 para |
| Çanta | Harita ustası | 3 | 1: pergel 10 → 7 sn; 2: devrilen cetvel hasar vermez; 3: zımbalı sayılar %70 yavaş |
| Çanta | **Kopya kâğıdı** (imza) | 1 | Bölümde bir kez, ölünce yarım canla dirilirsin |

Toplam maliyet 107 puan: 100 bölümle hepsi açılamaz.

**Sıfırlama:** Kantin'de, parayla. Fiyat: 200 × (sıfırlama sayısı + 1).

## 2. Yeni kuşanma yuvaları

Çanta ekranı yeniden tasarlanır: üstte kalem kutusu (ayakkabı · silgi · kalem), yanında hesap makinesi yuvası, altta mantar panoya iğnelenmiş 3 yapışkan not.

### Yapışkan notlar (3 pasif yuva)

Her not tek bir etki verir. Etki nadirlik çarpanıyla (×0,6 … ×2,2) ölçeklenir. Aynı tür not iki kez takılabilir, etkileri toplanır.

| Not | Renk | Sıradışı (×1) etkisi |
|---|---|---|
| XP notu | sarı | +%6 XP |
| Boss notu | pembe | Bosslara +%6 hasar |
| Para notu | yeşil | +%8 para |
| Can notu | mavi | Dalga sonunda +4 ek can |
| Mermi notu | turuncu | ÷ dolumu %8 hızlı |
| Kombo notu | mor | Tek/çift kombosu 1 öldürme kısa (Efsanevi ve üstünde 2) |

### Hesap makinesi (aktif yuva)

Bomba gibi atılır. Bilgisayarda **F** tuşu ya da **sağ tık**, telefonda oyun alanının sağ altındaki hesap makinesi butonu. Kısa basınca yakına düşer, basılı tuttukça (en fazla 1 sn) uzağa gider. Yere düşünce ekranı yanıp söner ve patlar. Patlama alanındaki bütün sayılar sıfıra yaklaşır. Oyuncuya zarar vermez.

| Model | Güç (Sıradışı) | Yarıçap | Bekleme |
|---|---|---|---|
| Cep hesap makinesi | 20 | 150 | 20 sn |
| Bilimsel hesap makinesi | 12 ve önce ÷2 uygular | 140 | 24 sn |
| Grafik hesap makinesi | 32 | 190 | 32 sn |

Güç nadirlik çarpanıyla ölçeklenir.

## 3. Yeni düşmanlar

### Kesirli sayı (`3/4`)

- − ve + **payı** sıfıra yaklaştırır. Pay 0 olunca düşman ölür.
- ÷ **paydayı** böler (kalan atılır). Payda 0 olursa: **TANIMSIZ!**
  - Sayı oyuncuya doğru 2 kat hızla koşar (en fazla 2,5 sn ya da 90 px yaklaşınca).
  - Durur, 2 saniye yanıp söner, sonra patlar.
  - Patlama 130 px içindeki oyuncuya hasar verir ve sayıları sıfıra yaklaştırır.
  - Tanımsız sayı vurulamaz, dokununca hasar vermez.
- Bölüm 12'den itibaren çıkar, 6. dünyada (Değişken Çarşısı) öne çıkar.

### Faktöriyel (`3!`)

- İlk vuruşta değerine açılır: `2! = 2`, `3! = 6`, `4! = 24`. O vuruş hasar vermez.
- En fazla `4!`. Bölüm 14'ten itibaren çıkar, 4. dünyada (Üs Ormanı) öne çıkar.

## 4. Eşya sistemi

- **Birleştirme:** Aynı tip ve aynı nadirlikte 5 eşya → 1 üst nadirlikte 1 eşya. En üst nadirlik birleştirilemez. Kuşanılmış eşya birleştirmeye girmez.
- **İsimli setler** (ayakkabı + silgi + kalem, nadirlik fark etmez):

| Set | Parçalar | Bonus |
|---|---|---|
| Sınav seti | Bot · Beyaz silgi · Uçlu kalem 0.7 | +%8 az hasar, ÷ +1 |
| Koşu seti | Spor ayakkabı · Hamur silgi · Uçlu kalem 0.5 | +%10 hız, atış %10 hızlı |
| Mürekkep seti | Bot · Kauçuk silgi · Dolma kalem | Leke 5 → 8 sn, +%5 az hasar |
| Ressam seti | Spor ayakkabı · Beyaz silgi · Fırça uçlu kalem | Sıçrama %50 → %75 |
| Fosforlu set | Kösele ayakkabı · Beyaz silgi · Fosforlu kalem | +%1 eşya şansı, +%10 XP |
| Tükenmez seti | Kösele ayakkabı · Hamur silgi · Tükenmez kalem | Yavaşlatma 3 → 5 sn, +%5 hız |

- **Kantin:** alış fiyatları +%20. Satış fiyatı eski taban fiyatın %30'u olarak kalır. Vitrine not ve hesap makinesi de gelir (toplam 5 eşya).
- **Nadirlik adı:** en üst nadirlik "Legendary" yerine **Mitik**.

## 5. Modlar

### Sonsuz mod

- Ana menüden her zaman oynanır.
- Dalgalar bitmez. Her dalgada düşman sayısı, hızı ve büyüklüğü yavaşça artar. Her 10. dalga boss.
- Skor = RP. En yüksek skor ve en uzun dalga kayda yazılır.
- Yetenek puanı vermez. Eşya düşme şansı %50 düşüktür (kesin düşüşler de %50 şansla düşer).
- XP kazanılır. Para: ulaşılan her dalga için 5 para.

### Günlük meydan okuma

- Günün tarihinden üretilen tohumla herkese aynı kural: dünya, bölüm zorluğu ve "günün kuralı".
- Günün kuralları: Kahve günü (bütün sayılar kahve lekeli), Asal günü (asal kombosu 1 asalla başlar), Bölme günü (÷ 2 kat hızlı dolar, ama − ve + gücü yarıya iner), Cetvel yağmuru, Hızlı sayılar, Kesir günü.
- Günde bir kez geçince +1 yetenek puanı ve para. Skor ve rekor sadece cihazda tutulur.

### Başarımlar

Yaklaşık 30 başarım (sayı silme, kombolar, bosslar, kesir, hesap makinesi, sonsuz mod, günlük, birleştirme, setler). Ödüller: bazıları 1 yetenek puanı (toplam en fazla 10), bazıları para ya da yapışkan not. Kazanınca oyun içinde bildirim çıkar, menüde liste ekranı vardır.

## 6. Kayıt

Yeni alanlar `sm_save_v1` içine eklenir, eski kayıtlar bozulmaz: `skills`, `resets`, `stats`, `ach`, `endlessBest`, `endlessWave`, `daily`. `equip` alanına `calc` ve `notes` (3 elemanlı dizi) eklenir.
