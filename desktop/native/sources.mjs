// Kilit dosyalarının dışındaki sabit kaynaklar: adres ve SHA-256 özetiyle.
export const NODE = {
  version: "26.15.1",
  "linux-64": {
    url: "https://nodejs.org/dist/v26.15.1/node-v26.15.1-linux-x64.tar.xz",
    sha256: "382e7f8a496c242fcfa2063d23d7904cb5b0629a6cb059e26548f047511e41ae",
  },
  "win-64": {
    url: "https://nodejs.org/dist/v26.15.1/node-v26.15.1-win-x64.zip",
    sha256: "d2547f11d5f9b9d227c73ae32ce7c47ea9acfdf1fe77421268909c5e0c37de1e",
  },
};

// conda-forge'da Windows ve PostgreSQL 18 için hazır pgvector yok; kaynaktan derlenir.
export const PGVECTOR = {
  version: "0.8.6",
  url: "https://github.com/pgvector/pgvector/archive/refs/tags/v0.8.6.tar.gz",
  sha256: "10bf9938906e5d643bbc4a7eea104b6f57ba4898e5b76b20e60484ea1d5a7f8f",
};

// Depodaki kepubify derlemeleri Linux ve macOS için; Windows'unki projenin kendi sürümünden gelir.
export const KEPUBIFY_WINDOWS = {
  version: "4.0.4",
  url: "https://github.com/pgaskin/kepubify/releases/download/v4.0.4/kepubify-windows-64bit.exe",
  sha256: "f3dee3ece063329661fef474262fe403812335bf1676eab35b672565bf195738",
};
