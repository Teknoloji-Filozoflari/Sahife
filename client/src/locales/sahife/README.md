# Sahife'nin kendi çevirileri

Bu klasör Sahife'ye aittir, BookOrbit'te yoktur. BookOrbit'in dil dosyaları bir üst klasördedir ve onlara burada dokunulmaz; günlük güncelleme bu yüzden çakışmaz.

- `tr.json`: Sahife'nin Türkçesi BookOrbit'inkinin önüne geçer. Burada olmayan satırlar BookOrbit'in Türkçesinden, orada da yoksa İngilizceden gelir.
- `az.json`, `kk.json`, `tk.json`, `uz.json`: yalnız Sahife'de olan diller. Menüdeki adları `packages/types/src/sahife-locales.ts` dosyasındadır.

Yeni eklenen, silinen ya da yer tutucusu (`{name}` gibi) değişen metinler İngilizce görünür; derleme bozulmaz, yalnız hangi satırların uymadığını yazar. İngilizcesi aynı yer tutucularla yeniden yazılan bir metnin çevirisi ise eski haliyle kalır.

Bir çeviriyi düzeltmek için ilgili dosyadaki satırı değiştirmek yeter. Sahife'yi anlatan satırlara doğrudan "Sahife" yazılır. "BookOrbit" yalnız gerçekten BookOrbit'e ait olan yerlerde kalır: telefon uygulamaları, KOReader eklentisi ve lisansın istediği satırlar. Lisansın istediği yasal satırlar (`components.legalNotices` altındaki `poweredBy`, `copyright`, `contributors`, `licenseSummary`) bilerek çevrilmedi, her dilde İngilizce aslıyla görünür.
