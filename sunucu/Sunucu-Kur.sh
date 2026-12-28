#!/bin/sh
# Sahife'yi bir sunucuya kurar: adresi sorar, rastgele bir parola üretir, ayarları
# depo klasöründeki .env dosyasına yazar ve Docker ile derleyip başlatır.
#   sh sunucu/Sunucu-Kur.sh                      sorarak
#   sh sunucu/Sunucu-Kur.sh 192.168.1.20         evdeki ağ ya da VPN
#   sh sunucu/Sunucu-Kur.sh sahife.ornek.com     internetten erişim (otomatik HTTPS)
#   sh sunucu/Sunucu-Kur.sh localhost            yalnız bu bilgisayar, parolasız
#   --yalniz-ayar                                .env dosyasını yazar, başlatmaz
# Ortam değişkenleri: SAHIFE_PORT (3000), SAHIFE_KITAPLAR (./books)
set -eu
cd "$(dirname "$0")/.."

start=1
host=""
for argument in "$@"; do
  case "$argument" in
    --yalniz-ayar) start=0 ;;
    -*) echo "Bilinmeyen seçenek: $argument" >&2; exit 2 ;;
    *) host=$argument ;;
  esac
done

if [ -e .env ]; then
  echo "Sahife zaten kurulmuş (.env var); parolan ve ayarların değişmesin diye dokunulmadı." >&2
  echo "Başlatmak ya da güncellemek için: docker compose up -d --build --wait" >&2
  exit 1
fi
if [ -e data/postgres ]; then
  echo "data/postgres klasörü duruyor ama .env yok. Yeni ayarlar eski veritabanını açamaz." >&2
  echo "Eski .env dosyanı geri koy; baştan kuracaksan data klasörünü başka yere taşı." >&2
  exit 1
fi
if [ "$start" -eq 1 ] && ! docker compose version >/dev/null 2>&1; then
  echo "Docker ve Compose gerekli: https://docs.docker.com/engine/install/" >&2
  exit 1
fi

port=${SAHIFE_PORT:-3000}
case "$port" in
  *[!0-9]*) echo "SAHIFE_PORT bir sayı olmalı." >&2; exit 2 ;;
esac
books=${SAHIFE_KITAPLAR:-./books}
case "$books" in
  /* | ./*) ;;
  *) echo "SAHIFE_KITAPLAR / ya da ./ ile başlayan bir klasör yolu olmalı." >&2; exit 2 ;;
esac
if printf '%s' "$books" | grep -q "[\"'\$:#\\\\]"; then
  echo "SAHIFE_KITAPLAR yolunda tırnak, iki nokta, #, \$ ya da ters bölü olamaz." >&2
  exit 2
fi

vpn='100\.(6[4-9]|[7-9][0-9]|1[01][0-9]|12[0-7])'
private="^(10|192\.168|172\.(1[6-9]|2[0-9]|3[01])|$vpn)\."
own=$(hostname -I 2>/dev/null | tr ' ' '\n' | grep . || true)

if [ -z "$host" ]; then
  # 172 ile başlayanlar çoğunlukla Docker'ın kendi ağlarıdır, önerilmez.
  suggestion=$(printf '%s\n' "$own" | grep -E "^(10|192\.168|$vpn)\." | head -n 1 || true)
  echo "Sahife'yi hangi adresten açacaksın?"
  echo "  - Yalnız evdeki ağdan: sunucunun yerel adresi (ör. 192.168.1.20)"
  echo "  - İnternetten: bu sunucuya yönlendirdiğin alan adı (ör. sahife.ornek.com)"
  echo "  - Yalnız bu bilgisayardan, parolasız: localhost"
  printf 'Adres%s: ' "${suggestion:+ [$suggestion]}"
  read -r host || true
  host=${host:-$suggestion}
fi
host=$(printf '%s' "$host" | tr '[:upper:]' '[:lower:]')
case "$host" in
  "" | *[!a-z0-9.-]* | .* | *. | -* | *..*)
    echo "Yalnız adresi yaz; http://, port ve boşluk olmadan. Ör. 192.168.1.20 ya da sahife.ornek.com" >&2
    exit 2
    ;;
esac

# Özel ağ adresleri http ile, alan adları Caddy üzerinden HTTPS ile açılır.
mode=https
case "$host" in
  localhost | 127.0.0.1) mode=yerel ;;
  *[!0-9.]*)
    case "$host" in
      *.local | *.lan | *.internal | *.home.arpa | *.ts.net) mode=http ;;
      *.*) ;;
      *) mode=http ;;
    esac
    ;;
  *)
    if ! printf '%s' "$host" | grep -Eq '^((25[0-5]|2[0-4][0-9]|1[0-9][0-9]|[1-9]?[0-9])\.){3}(25[0-5]|2[0-4][0-9]|1[0-9][0-9]|[1-9]?[0-9])$'; then
      echo "$host geçerli bir adres değil." >&2
      exit 2
    fi
    if ! printf '%s' "$host" | grep -Eq "$private"; then
      echo "$host internete açık bir adres. Parolan şifresiz gitmesin diye alan adı gerekir; ya da VPN (ör. Tailscale) kullan." >&2
      exit 2
    fi
    mode=http
    ;;
esac

# Ev ağı ya da VPN seçildiyse yalnız o adres dinlenir. Sunucunun ayrıca internete açık
# bir adresi olabilir; Sahife oradan şifresiz http ile açılmamalı.
listen=""
if [ "$mode" = http ]; then
  case "$host" in
    *[!0-9.]*)
      for candidate in $(getent ahostsv4 "$host" 2>/dev/null | awk '{print $1}' | sort -u | grep -E "$private" || true); do
        if printf '%s\n' "$own" | grep -Fxq "$candidate"; then
          listen=$candidate
          break
        fi
      done
      case "$host" in
        *.ts.net) [ -n "$listen" ] || listen=$(printf '%s\n' "$own" | grep -E "^$vpn\." | head -n 1 || true) ;;
      esac
      if [ -z "$listen" ]; then
        echo "$host adının bu sunucudaki hangi adres olduğu bulunamadı. Ad yerine sunucunun yerel ya da VPN adresini yaz, ör. 192.168.1.20" >&2
        exit 2
      fi
      ;;
    *)
      if [ -n "$own" ] && ! printf '%s\n' "$own" | grep -Fxq "$host"; then
        echo "$host bu sunucunun adresi değil. Sunucudaki adresler:" $own >&2
        exit 2
      fi
      listen=$host
      ;;
  esac
fi

secret() {
  value=$(head -c 32 /dev/urandom | od -An -v -tx1 | tr -d ' \n')
  [ "${#value}" -eq 64 ] || { echo "Rastgele anahtar üretilemedi." >&2; exit 1; }
  printf '%s' "$value"
}
password=""
if [ "$mode" != yerel ]; then
  password=$(LC_ALL=C tr -dc 'a-hjkmnp-z2-9' </dev/urandom | head -c 20)
  [ "${#password}" -eq 20 ] || { echo "Parola üretilemedi." >&2; exit 1; }
fi
postgres_password=$(secret)
jwt_secret=$(secret)
setup_token=$(secret)
email_key=$(secret)
migration_key=$(secret)
request_key=$(secret)
ai_key=$(secret)

# Dosyalar betiği çalıştıran kişinin olsun; sudo ile çalıştıysa sudo'yu yazanın.
uid=${SUDO_UID:-$(id -u)}
gid=${SUDO_GID:-$(id -g)}
[ "$uid" -ne 0 ] || { uid=1000; gid=1000; }

case "$mode" in
  https) address="https://$host" ;;
  yerel) address="http://localhost:$port" ;;
  *) address="http://$host:$port" ;;
esac

if [ ! -e "$books" ]; then
  mkdir -p "$books"
  [ "$(id -u)" -ne 0 ] || chown "$uid:$gid" "$books"
fi

(
  umask 077
  {
    echo "# sunucu/Sunucu-Kur.sh yazdı. Bu dosyada parolan ve anahtarların var; paylaşma, yedekle."
    echo "COMPOSE_PATH_SEPARATOR=:"
    if [ "$mode" = https ]; then
      echo "COMPOSE_FILE=docker-compose.yml:sunucu/compose.yaml:sunucu/compose.https.yaml"
      echo "SAHIFE_DOMAIN=$host"
    elif [ "$mode" = http ]; then
      echo "COMPOSE_FILE=docker-compose.yml:sunucu/compose.yaml:sunucu/compose.ag.yaml"
      echo "# Sahife yalnız bu adresten açılır. Sunucunun adresi değişirse burayı ve APP_URL'i düzelt."
      echo "SAHIFE_AG_ADRESI=$listen"
      echo "SAHIFE_AG_PORTU=$port"
    else
      echo "COMPOSE_FILE=docker-compose.yml:sunucu/compose.yaml"
      echo "# Arada vekil sunucu yok; uydurulmuş bir adres başlığına inanılmasın."
      echo "TRUST_PROXY=false"
    fi
    echo "APP_IMAGE=sahife:local"
    echo "APP_URL=$address"
    echo "APP_PORT=127.0.0.1:$port"
    echo
    echo "# Tek kullanıcı: hesap formu yok, yalnız parola sorulur. Geri alma: sunucu/README.md"
    echo "SINGLE_USER=true"
    echo "SINGLE_USER_PASSWORD=$password"
    echo "# Sahife'yi bu kadar süre hiç açmayan cihaz parolayı yeniden girer."
    echo "JWT_REFRESH_EXPIRES_IN=90d"
    echo
    echo "BOOKS_HOST_PATH=$books"
    echo "PUID=$uid"
    echo "PGID=$gid"
    echo
    echo "POSTGRES_USER=sahife"
    echo "POSTGRES_PASSWORD=$postgres_password"
    echo "POSTGRES_DB=sahife"
    echo "JWT_SECRET=$jwt_secret"
    echo "SETUP_BOOTSTRAP_TOKEN=$setup_token"
    echo "EMAIL_ENCRYPTION_KEY=$email_key"
    echo "MIGRATION_ENCRYPTION_KEY=$migration_key"
    echo "BOOK_REQUEST_ENCRYPTION_KEY=$request_key"
    echo "AI_ENCRYPTION_KEY=$ai_key"
  } >.env
)

if [ "$start" -eq 1 ]; then
  echo "Sahife derleniyor ve başlatılıyor. İlk sefer uzun sürer; pencereyi kapatma."
  if ! docker compose up -d --build --wait; then
    echo >&2
    echo "Sahife başlatılamadı. Ayarlar .env dosyasında duruyor; sorunu giderince: docker compose up -d --build --wait" >&2
    exit 1
  fi
fi
echo
echo "Adres : $address"
if [ "$mode" = yerel ]; then
  echo "Parola yok: Sahife yalnız bu bilgisayardan açılır."
else
  echo "Parola: $password"
  echo "Her cihazda bir kez sorulur. Parola .env dosyasında da duruyor."
fi
if [ "$mode" = https ]; then
  echo "Sertifika ilk açılışta alınır: $host bu sunucuyu göstermeli, 80 ve 443 portları açık olmalı."
fi
