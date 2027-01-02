<div align="center">

<img src="docs/images/sahife-icon.png" alt="Sahife simgesi" width="112" height="112">

# Sahife

**Kitapların için kendi bilgisayarında ya da sunucunda duran kişisel kütüphane.**<br>
E-kitap, PDF, çizgi roman ve sesli kitapların tek yerde; oku, dinle, kaldığın yerden sürdür.

[![Lisans: AGPL 3.0](https://img.shields.io/badge/Lisans-AGPL--3.0-blue)](LICENSE)
[![BookOrbit üzerine kurulu](https://img.shields.io/badge/BookOrbit-%C3%BCzerine%20kurulu-555555)](https://github.com/bookorbit/bookorbit)

[**Kur**](#kurulum) · [Neler yapabilir?](#neler-yapabilir) · [Ekran görüntüleri](#ekran-görüntüleri) · [Sahife'ye özel olanlar](#sahifeye-özel-olanlar) · [Sık sorulanlar](#sık-sorulanlar) · [Lisans](#lisans-ve-bookorbit)

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/sahife/genel-bakis-koyu.webp">
  <img src="docs/images/sahife/genel-bakis.webp" alt="Sahife'nin ana sayfası: okunan kitaplar, yıllık hedef, okuma serisi ve son eklenenler" width="100%">
</picture>

</div>

> [!NOTE]
> Sahife, [BookOrbit](https://github.com/bookorbit/bookorbit)'in değiştirilmiş bir sürümüdür; resmî bir BookOrbit sürümü değildir.
>
> **This is a modified version of BookOrbit and is not an official BookOrbit release.** Son değişiklik (last modified): 2027-01-02.

Sahife'yi iki türlü kurabilirsin. İkisinde de hesap açmazsın ve kitap dosyaların senin makinende kalır.

- **[Bilgisayarına](#bilgisayarına-kur):** çift tıklayınca açılan bir uygulama. Yalnız o bilgisayardan kullanılır, parola sorulmaz.
- **[Sunucuya](#sunucuya-kur):** evdeki bir bilgisayar ya da kiraladığın bir sunucu. Telefonundan ve tabletinden de aynı kütüphaneyi açarsın; her cihazda bir kez parolanı girersin.

## Kurulum

### Bilgisayarına kur

Sistemine uyan dosyayı indir. Docker ya da başka bir program gerekmez; her paket 64 bit Intel ve AMD işlemciler içindir.

| Sistem                  | Dosya                                                                                                                                 |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| Windows 10 ve 11        | [Sahife-Kurulum.exe](https://github.com/Teknoloji-Filozoflari/sahife/releases/latest/download/Sahife-Kurulum.exe)                     |
| Debian, Ubuntu, Pardus  | [Sahife-linux-amd64.deb](https://github.com/Teknoloji-Filozoflari/sahife/releases/latest/download/Sahife-linux-amd64.deb)             |
| Fedora                  | [Sahife-linux-x86_64.rpm](https://github.com/Teknoloji-Filozoflari/sahife/releases/latest/download/Sahife-linux-x86_64.rpm)           |
| Arch                    | [Sahife-linux-x64.pacman](https://github.com/Teknoloji-Filozoflari/sahife/releases/latest/download/Sahife-linux-x64.pacman)           |
| Diğer Linux dağıtımları | [Sahife-linux-x86_64.AppImage](https://github.com/Teknoloji-Filozoflari/sahife/releases/latest/download/Sahife-linux-x86_64.AppImage) |

Paketler imzalı değil, bu yüzden Windows ilk açılışta "Windows kişisel bilgisayarınızı korudu" diyebilir. Dosyayı bu sayfadan indirdiysen **Ek bilgi → Yine de çalıştır** ile devam et.

Sahife açılınca yeni bir kütüphane oluştur ve kitaplarının durduğu klasörü seç. Dosyaların yerinden oynamaz. Kütüphanenin kendisi (kapaklar, okuma ilerlemen, notların) şu klasördedir; yedek almak için Sahife'yi kapatıp bu klasörü kopyala:

- **Windows:** `%LOCALAPPDATA%\Sahife\data`
- **Linux:** `~/.local/share/sahife/data`

Güncellemek için yeni sürümün dosyasını indirip kur; kütüphanen kalır. Uygulama yeni sürüm çıkınca söyler, kendiliğinden kurmaz.

Kobo cihazı eşitleme ve telefondan okuma ağa açık bir Sahife ister, bunlar için sunucuya kur. DjVu belgeler Windows uygulamasında açılmaz.

### Sunucuya kur

Sunucuda **Docker** ve **git** kurulu olmalı.

```sh
git clone https://github.com/Teknoloji-Filozoflari/sahife.git
cd sahife
sh sunucu/Sunucu-Kur.sh
```

Betik Sahife'yi hangi adresten açacağını sorar, parolanı üretir ve sonunda ikisini de ekrana yazar.

| Nereden açacaksın?        | Yazacağın adres                                | Bağlantı                               |
| ------------------------- | ---------------------------------------------- | -------------------------------------- |
| Evdeki ağdan ya da VPN'le | Sunucunun yerel adresi, örneğin `192.168.1.20` | `http`, şifresiz                       |
| İnternetten               | Alan adın, örneğin `sahife.ornek.com`          | `https`, sertifika kendiliğinden gelir |
| Yalnız o bilgisayardan    | `localhost`                                    | Parola sorulmaz                        |

Hazır bir Docker imajı yok; Sahife sunucuda koddan derlenir. Bu yüzden ilk kurulum uzun sürer ve yaklaşık 4 GB bellek ister.

#### Sunucuda ilk açılış

1. Kitaplarını sunucuda, depodaki `books` klasörüne koy. Başka bir klasör kullanacaksan kurulumda [`SAHIFE_KITAPLAR`](sunucu/README.md#kurulum) ile göster.
2. Sahife'yi aç, parolanı gir ve yeni bir kütüphane oluştur. Klasör olarak `/books` seç.
3. Tarama bitince kitapların kapakları ve bilgileriyle listelenir.

#### Sunucuyu güncelleme

```sh
git pull && docker compose up -d --build --wait
```

Yedek alma, parola değiştirme ve ağ ayarları: [sunucu rehberi](sunucu/README.md).

## Neler yapabilir?

### Oku ve dinle

- **Tarayıcıda okuma:** EPUB, KEPUB, MOBI, AZW3, AZW ve FB2 kitaplar, PDF ve DjVu belgeler, CBZ, CBR ve CB7 çizgi romanlar.
- **Sesli kitap:** M4B, MP3, M4A, OPUS, OGG ve FLAC; bölümler, hız ayarı ve uyku zamanlayıcısıyla.
- **Kendi yazı tiplerin:** yazı tipi yükle; satır aralığını, kenar boşluklarını ve temayı kendine göre ayarla.
- **Altı çizili yerler ve notlar:** hepsi tek sayfada toplanır; Markdown, CSV ya da JSON olarak dışa aktarılır.

### Kütüphaneni düzenle

- **Kitap bilgileri ve kapaklar:** Google Books, Open Library, Goodreads ve Amazon gibi 12 kaynaktan gelir. Her alanı elle de düzeltebilirsin.
- **Seriler, yazarlar, koleksiyonlar:** bir serinin hangi cildinin eksik olduğunu gör, kendi listelerini yap.
- **Akıllı kapsamlar:** "okunmamış, 400 sayfadan uzun bilim kurgu" gibi bir kural yaz, liste kendini günceller.
- **Yinelenen kitaplar:** aynı kitabın kopyalarını okuma ilerlemen kaybolmadan birleştir.
- **Gelen kitaplar:** bir klasöre bıraktığın dosyaları kütüphaneye girmeden önce gözden geçir.

### Cihazlarını bağla

- **Kobo:** kitapların, okuma ilerlemen ve altını çizdiklerin eşitlenir.
- **KOReader:** hazır ayarlı eklentiyi Sahife'nin ayarlarından indir; kütüphanene cihazdan göz at.
- **OPDS ve Kindle:** OPDS destekleyen okuma uygulamalarını bağla, kitabı e-postayla Kindle'a gönder.
- **Hardcover, Readwise ve StoryGraph:** okuma durumunu ya da alıntılarını bu hesaplarına aktar.

### Okumanı takip et

- **İstatistikler ve hedefler:** okuma süren, serilerin, yıllık hedefin ve bitirdiğin kitapların geçmişi.
- **Başarılar:** okudukça açılır. İstemezsen **Ayarlar → Hesap** altından kapatırsın.
- **Bildirimler:** ntfy, Telegram, Discord, e-posta ya da tarayıcı üzerinden.

Booklore, Grimmory, Audiobookshelf ya da Calibre-Web Automated kullanıyorsan kütüphaneni ve okuma geçmişini Sahife'ye taşıyabilirsin.

## Ekran görüntüleri

Görseller örnek bir kitaplıkla alındı; tıklayınca büyür. Sahife'nin açık ve koyu görünümü var.

<table>
  <tr>
    <td width="50%"><strong>Kütüphane</strong><br>Bütün kitapların kapaklarıyla, süzgeç ve aramayla.<br><a href="docs/images/sahife/kitaplik.webp"><img src="docs/images/sahife/kitaplik.webp" alt="Kapaklarıyla dizilmiş 16 kitaplık kütüphane" width="100%"></a></td>
    <td width="50%"><strong>Okuyucu</strong><br>Yazı boyutunu, yazı tipini ve sayfa rengini sen seç.<br><a href="docs/images/sahife/okuyucu.webp"><img src="docs/images/sahife/okuyucu.webp" alt="E-kitap okuyucu ve açık ayar paneli" width="100%"></a></td>
  </tr>
  <tr>
    <td width="50%"><strong>İstatistikler</strong><br>Ne zaman, ne kadar okudun; yılın tek sayfada.<br><a href="docs/images/sahife/istatistikler.webp"><img src="docs/images/sahife/istatistikler.webp" alt="Okuma takvimi, bitirilen kitaplar ve okuma ritmi" width="100%"></a></td>
    <td width="50%"><strong>Zaman çizelgesi</strong><br>Hangi gün hangi kitabı ne kadar okuduğun.<br><a href="docs/images/sahife/zaman-cizelgesi.webp"><img src="docs/images/sahife/zaman-cizelgesi.webp" alt="Güne göre okuma oturumları" width="100%"></a></td>
  </tr>
</table>

## Sahife'ye özel olanlar

Yukarıdaki özelliklerin neredeyse tamamı BookOrbit'ten gelir. Sahife'nin eklediği ve değiştirdiği şeyler:

- **Hesap yerine tek parola.** Kullanıcı adı, e-posta ve kayıt formu yok. Parola yoksa Sahife ağa açılmaz. Hesap sistemi silinmedi; istersen [geri açarsın](sunucu/README.md#geri-alma).
- **Bilgisayar uygulaması.** Windows ve Linux'ta çift tıklayınca açılır; veritabanı ve gereken programlar paketin içindedir.
- **Türkçe kurulum betiği.** Adresi sorar, parolayı ve anahtarları üretir, alan adın varsa HTTPS'i de kurar.
- **Beş dilde kendi çevirisi.** Türkçe baştan sona çevrildi; Azerbaycan Türkçesi, Kazakça, Türkmence ve Özbekçe eklendi. Arayüz toplam 29 dilde açılır.
- **BookOrbit'ten günlük güncelleme.** Yeni özellikler ve düzeltmeler her gün bu depoya kendiliğinden alınır. Sunucundaki kopya, sen [güncelleme komutunu](#sunucuyu-güncelleme) çalıştırınca yenilenir.

Çeviriler yapay zekâ yardımıyla düzeltildi. Özellikle Kazakça ve Türkmenceyi anadili olan biri henüz gözden geçirmedi. Yanlış bir satır görürsen [yaz](https://github.com/Teknoloji-Filozoflari/Sahife/issues) ya da [çeviri dosyasında](client/src/locales/sahife/README.md) düzelt.

## Sık sorulanlar

<details>
<summary><b>Telefonda nasıl kullanırım?</b></summary>

Sahife'yi [sunucuya kur](#sunucuya-kur), sonra telefonunun tarayıcısından adresini aç. Sahife'nin kendi telefon uygulaması yok. BookOrbit'in uygulaması Sahife ile gerçek bir telefonda henüz denenmedi; denemek istersen [sunucu rehberine](sunucu/README.md#telefon-uygulaması-kobo-ve-koreader) bak.
</details>

<details>
<summary><b>Kitaplarım bir yere gönderiliyor mu?</b></summary>

Kitap dosyaların kendi bilgisayarında ya da sunucunda durur. Kitap bilgisi ve kapak aranırken kitabın adı, yazarı ya da ISBN'i seçili kaynaklara gönderilir. Kindle'a gönderme, Hardcover ve bildirimler gibi bağlantılar yalnız sen kurarsan çalışır.
</details>

<details>
<summary><b>Parolamı unuttum.</b></summary>

Sunucudaki `.env` dosyasında, `SINGLE_USER_PASSWORD` satırında durur. Değiştirmek için satırı düzenleyip `docker compose up -d` çalıştır; bütün cihazlar yeni parolayı ister.
</details>

<details>
<summary><b>Ailemden biri kendi hesabıyla kullanabilir mi?</b></summary>

Tek parolalı kurulum bir kişi için düşünüldü; parolayı bilen herkes aynı kütüphaneyi ve aynı okuma geçmişini görür. Ayrı hesaplar için [hesaplı girişe dön](sunucu/README.md#geri-alma).
</details>

<details>
<summary><b>BookOrbit yerine neden Sahife?</b></summary>

Tek başına kullanacaksan, hesap açmadan ve Türkçe bir kurulumla başlamak istiyorsan Sahife sana göre. Hazır Docker imajı ya da resmî destek istiyorsan [BookOrbit](https://github.com/bookorbit/bookorbit)'i kur.
</details>

## Geliştirme ve katkı

Hata ve öneriler için [issue aç](https://github.com/Teknoloji-Filozoflari/Sahife/issues). Sorun BookOrbit'te de varsa düzeltme oradan gelir.

Sunucu NestJS, arayüz Vue 3, veritabanı PostgreSQL'dir. Bilgisayar uygulaması `desktop` klasöründedir; paketin nasıl yapıldığını [build.mjs](desktop/build.mjs) anlatır. Kodu bilgisayarında çalıştırmak için BookOrbit'in İngilizce [geliştirme rehberine](docs/DEVELOPMENT.md) bak. `docs` klasöründeki diğer belgeler de BookOrbit'indir.

## Lisans ve BookOrbit

Sahife, neon ve BookOrbit katkıcılarının geliştirdiği [BookOrbit](https://github.com/bookorbit/bookorbit) üzerine kuruludur. Emekleri için teşekkürler; projeyi beğendiysen asıl depoya da yıldız ver.

Copyright (C) 2025-2026 neon and BookOrbit contributors.

Kaynak kodu [GNU AGPL v3.0](LICENSE) (`AGPL-3.0-only`) altındadır; BookOrbit'in [ek şartları](ADDITIONAL_TERMS.md) da geçerlidir. Atıf ve yasal bilgiler: [NOTICE](NOTICE). Kitabı sesiyle eşleyen parçalar Storyteller ekibinindir: [teşekkür](docs/READ_ALOUD.md#credits).
