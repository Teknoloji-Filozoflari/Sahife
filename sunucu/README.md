# Sahife'yi sunucuya kurma

Sahife'yi bir sunucuya kurar; bilgisayardan ve telefondan tarayıcıyla açarsın. Hesap açma formu yoktur. Her cihazda bir kez parola girersin.

## Kurulum

Sunucuda Docker ve git kurulu olmalı. Sahife'nin hazır bir Docker imajı yok, betik onu sunucuda koddan derler. İlk derleme uzun sürer ve bellek ister; 4 GB bellek (ya da takas alanı) ayırman iyi olur.

```sh
git clone https://github.com/Teknoloji-Filozoflari/sahife.git
cd sahife
sh sunucu/Sunucu-Kur.sh
```

Betik adresi sorar, parolayı üretir ve sonunda ikisini de yazar.

| Adres                                | Nasıl açılır                                                  |
| ------------------------------------ | ------------------------------------------------------------- |
| `192.168.1.20` gibi ev ağı ya da VPN | `http://192.168.1.20:3000`, bağlantı şifresizdir              |
| `sahife.ornek.com` gibi alan adı     | `https://sahife.ornek.com`, sertifikayı Caddy alır ve yeniler |
| `localhost`                          | Yalnız o bilgisayardan, parolasız                             |

Alan adı bu sunucuyu göstermeli, 80 ve 443 portları açık olmalı. İnternete açık çıplak bir IP adresi kabul edilmez, çünkü parola şifresiz giderdi.

Ev ağı ya da VPN seçildiğinde Sahife yalnız o adresi dinler. Sunucunun ayrıca internete açık bir IP adresi olsa da oradan açılmaz. VPN sunucu açılırken geç bağlanırsa Sahife adresi kendisi bekler. Adres değişirse `.env` içindeki `SAHIFE_AG_ADRESI` ve `APP_URL` satırlarını düzeltip `docker compose up -d` çalıştır. Sunucuda güvenlik duvarı açıksa bu porta ev ağından ya da VPN'den izin ver.

Kitaplar varsayılan olarak depodaki `books` klasöründe durur ve Sahife'de `/books` olarak görünür. Başka bir klasör ya da port için:

```sh
SAHIFE_KITAPLAR=/srv/kitaplar SAHIFE_PORT=8080 sh sunucu/Sunucu-Kur.sh
```

## Güncelleme

```sh
git pull && docker compose up -d --build --wait
```

## Yedek

`.env` dosyasını, `data` klasörünü ve kitap klasörünü yedekle. `.env` olmadan veritabanı açılmaz.

## Parola

- Parola `.env` içindeki `SINGLE_USER_PASSWORD` satırındadır. Değiştirmek için satırı düzenle ve `docker compose up -d` çalıştır. Bütün cihazlar çıkış yapar ve yeni parolayı ister.
- Bir cihaz 90 gün hiç açılmazsa parolayı yeniden sorar. Süre `JWT_REFRESH_EXPIRES_IN` satırındadır.
- Art arda 5 yanlış denemeden sonra yeni girişler 15 dakika kapanır. Açık olan cihazlar çalışmayı sürdürür.
- Parola yoksa ve Sahife ağdan açılabiliyorsa uygulama başlamaz.
- Parolasız kurulumun önüne ters vekil sunucu (nginx, Caddy) koyma. Vekil, uzaktan gelen isteği bu bilgisayardan gelmiş gibi gösterebilir. Önce parola koy.

## Telefon uygulaması, Kobo ve KOReader

- **BookOrbit telefon uygulaması:** sunucu adresini, kullanıcı adı olarak `sahife` yazarak aynı parolayla girersin. Sunucu tarafı denendi, uygulamanın kendisi denenmedi.
- **KOReader ve OPDS:** Sahife'nin ayarlarından ayrı bir kullanıcı adı ve parola açılır. Sahife parolası bunlarda çalışmaz.
- **Kobo:** ayarlardan cihaz eklenir, Sahife cihaza özel bir adres verir.

## Geri alma

Hesap sistemi yerinde durur. `.env` içinde `SINGLE_USER=false` yapıp `docker compose up -d` çalıştırınca normal giriş ekranı gelir; kullanıcı adı `sahife`, parola aynıdır. Parolasız kurduysan önce bir parola koyup Sahife'yi bir kez başlat, yoksa giriş yapacak parola olmaz.

Hesapları olan eski bir kurulumda `SINGLE_USER=true` yapılırsa Sahife başlamaz ve hesaplara dokunmaz.
