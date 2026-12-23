# Changelog

Tüm önemli değişiklikler bu dosyada tutulur.
Format: tarih + kısa maddeler.

## 2026-12-23
- Dikte (Dictation) alistirma modu eklendi: cumle dinletilir, kullanici duydugunu yazar.
- ь/ъ toleransi, noktalama/buyuk-kucuk harf yoksayma ve Not Quite + Gramer Tablosu destegi eklendi.
- Dikte modu Karisik Mod'a dahil edilmedi; Unite Testi degistirilmedi.
- Tailwind v4 dark: varyanti html.dark sinifina baglanarak masaustu (SidebarAds) ve mobil (MobileBottomAd) reklam cubuklarinin gunduz modunda sicak kirik beyaz tema ile tam uyumlu gorunmesi saglandi.
- Gunduz (Light) modu saf beyaz/soguk mavi parlaklik yerine goz yormayan sicak kagit ve kirik beyaz tonlarina (#f4f1ea arka plan, #faf8f4 kartlar, #262522 yumusak komur metin) guncellendi.
- Footer'daki Portfolyo butonu kaldirilarak yerine goz yormayan sade bir "Hakkinda / About" butonu eklendi; tiklandiginda Ayarlar sayfasindaki Hakkinda bolumune smooth sekilde kaydiriyor.
- Gunduz (Light) modu saf beyaz/soguk mavi parlaklik yerine goz yormayan sicak kagit ve kirik beyaz tonlarina (#f4f1ea arka plan, #faf8f4 kartlar, #262522 yumusak komur metin) guncellendi.
- Footer'daki Portfolyo butonu kaldirilarak yerine goz yormayan sade bir "Hakkinda / About" butonu eklendi; tiklandiginda Ayarlar sayfasindaki Hakkinda bolumune smooth sekilde kaydiriyor.
- Ayarlar sayfasindaki contact-wrapper bolumunden WhatsApp mockup karti kaldirilarak yerine Telegram (@nwexys) mockup karti eklendi.
- Fiil gramer tablolarindaki gecmis zaman "я (ben)" ve "ты (sen)" satirlarina hafif "(eril / dişil)" ve "(masculine / feminine)" cinsiyet etiketleri eklendi.
- Unite Ders (Lesson) kartlarindaki tum cekimli kelimelere ayni "Gramer Tablosunu Ac / Open Grammar Table" paneli eklendi.
- Yazma modlarinda (Practice, Mistakes ve Unite Practice — Fill in the Blank ve Listening) kelime dogru yazilip gramer cekimi/hali yanlis secildiginde (orn. "новый" yerine "новой") cevap yanlis kabul edilerek kirmizi-turuncu "Not Quite / Tam Degil" geri bildirimi gosterildi.
- Gramer hatasi olan yanlis cevaplarin altina turuncu-sari "Open Grammar Table / Gramer Tablosunu Ac" butonu ve yalnizca o kelimenin (sifat, isim veya fiil) cekim tablosunu TR/EN olarak gosteren modal panel eklendi (/grammar bolumune dokunulmadan).

## 2026-12-17
- Multiple Choice sorularinda Sayilar unitesinden (unit-02) gelen sorulara yalnizca sayilar, diger unitelerden gelen sorulara ise yalnizca sayi olmayan kelimeler sik olarak eklenecek sekilde ayrim yapildi.
- Kisi zamiri (я, ты, он, она, оно, мы, вы, они) iceren fiil sorularinda (Multiple Choice cumleli sorular ve Fill in the Blank) cevaplar kisi zamirine gore cekimli hale getirildi (orn. "она слушает").
- Fill in the Blank modunda kisi zamirli fiillerde cekim yerine mastar yazilmasi (orn. "слушает" yerine "слушать") dogru kabul edilip, turuncu fark gosterimiyle dogru cekim eki belirtildi.
- Yazma alistirmalarinda (Fill in the Blank ve Listening — Practice, Mistakes ve Unite Practice) Ь/ь veya Ъ/ъ harfleri unutuldugunda cevap dogru kabul edilip, kullanicinin yazdigi kelime turuncu renkte ve yaninda dogru yazimda eksik/yanlis isaret harfi vurgulanarak gosterildi.
- TTS seslendirme gecikmesi ve "жить" gibi kisa kelimelerde ilk hece kesilmesi sorunu giderildi (Web Audio API sessiz lead-in uyandirma, yerel ses onceligi, kisa kelimeler icin daha net okuma hizi, Chrome GC korumasi ve onbellekli yedek ses oynatma).

## 2026-12-10
- Practice unite secimine gercek ilerlemeyi bozmadan tum uniteleri gecici olarak acan "Unlock All Units" ve eski haline donduren "Revert Changes" butonlari eklendi.

## 2026-12-05
- Practice ve Mistakes soru kartlarinin sol ust kosesine (Matching'de sol sutun ogelerine) sorunun ait oldugu unite rozeti eklendi.
- Mistakes sayfasina tum modlarda "Skip" (Gec) butonu, cevap sonrasi kelime ceviri gosterimi ve Dinleme modunda otomatik seslendirme eklendi.
- Practice modunda tek oturum icinde ve arka arkaya oturumlarda ayni sorularin tekrar gelmesi engellendi.
- TTS seslendirmesinde iptal edilen konusmalarin yedek (ikinci) sesi tetiklemesi duzeltildi.
- Renkler unitesinden sonradan eklenen 5 renk ve ilgili ekstra sozluk kayitlari kaldirildi.

## 2026-12-02
- Uniteler arasinda ayni olan (mukerrer) kelimeler tespit edilip, onceki unitelerde kalacak sekilde sonraki unitelerden temizlendi.
- unit-01-greetings.json dosyasindan g27 ve g29 idli kelimeler kaldirildi.

## 2026-12-01
- Include All Words hatasi giderildi, tum A1 ve A2 uniteleri taraniyor.
- Gramer tablolarinda sadece secili ceviri dilinin (TR/EN) sutunu gosteriliyor.
- Tum unitelere (Sayilar haric) yeni kelimeler eklendi.
- Doga ve Hayvanlar (A2) unitisi ile Zarflar gramer notu eklendi.
- Kapsamli dil ve ceviri denetimi yapildi.
- Ana sayfaya A1 ve A2 seviye sekmeleri eklendi.
- Seyahat, Is, Duygular ve Alisveris uniteleri eklendi.
- Fiil Aspekti, Hareket Fiilleri, Emir Kipi ve Genitif Cogul gramer notlari eklendi.

## 2026-11-27
- Buy Me a Coffee reklam tiklamalarina cihaz/sistem (device, os, browser, screen_size), tekil ziyaretci (visitor_id), oturum suresi (session_duration_sec) ve Netlify uzerinden ulke/sehir (country, city) takibi eklendi (/api/ad-click).
- Practice ve Unite Testlerindeki tum soru tiplerine "Skip" (Gec) butonu eklendi.
- Gecilen sorular yanlis kabul edilip Mistakes (Yanlislar) havuzuna eklendi.
- Ayarlar sayfasindaki social-icons bolumune Buy Me a Coffee ikonu eklendi; contact-wrapper icindeki Discord karti kaldirilarak yerine interaktif kahve sayaci (1/3/5) ve QR kodlu ozel Buy Me a Coffee karti eklendi.
- Masaustu dikey reklam alanlari (SidebarAds) ve mobil alt bant reklami (MobileBottomAd) buymeacoffee.com/nwexy destek karti olarak TR/EN dil destegiyle uyarlandi.
- Mobil cihazlar icin ekranin altindan cikan (sticky bottom) reklam bandi eklendi.
- Reklamlarin Test Yourself ve Practice sayfalarinda (yazi yazarken) cikmasi engellendi.
- Mobil reklamlar icin oturum bazli kapatma (sessionStorage) eklendi.
- Reklamlar icin sag ve sol dikey alanlar (placeholder) eklendi.
- Reklamlar 3 dakikada bir cikacak sekilde, 15 saniye kalacak sekilde ve kapatilabilir (session bazli) olacak sekilde zamanlandi.
- Reklamlar mobil cihazlarda gizlendi.

## 2026-11-26
- Practice sayfasindaki SpeedType (Ozel Araclar) bolumu tamamlanan unite kosulunun disina tasindi; siteye ilk kez girildiginde (0 unite acik olsa bile) gorunur hale getirildi.
- Netlify CLI (`netlify-cli`) ve `netlify.toml` / `@netlify/plugin-nextjs` yapilandirmasi tamamlandi; `.netlify` klasoru `.gitignore` dosyasina eklendi.
- Yaris (Race) modunda sure doldugunda `playerDone` durumunun guncellenmemesi, rakip beklenirken sonuc ekranina gecilmemesi, matchmaking broadcast beklemesi ve presence tabanli baglanti kopma algilama duzeltildi.
- Yaris (Race) modu Supabase Realtime ile yeniden yazildi; in-memory SSE backend (lib/race-hub.ts ve app/api/race/route.ts) tamamen kaldirildi.
- Matchmaking artik Supabase Presence ile istemci tarafinda yapiliyor; sunucu tarafinda state tutulmuyor.
- Yaris sirasindaki ilerleme ve sonuc bilgileri Supabase Broadcast uzerinden gercek zamanli iletiliyor.
- Netlify gibi serverless platformlarda 1v1 cok oyunculu yaris modu artik calisiyor.
- lib/supabase.ts istemci modulu eklendi; .env.local dosyasina Supabase URL ve publishable key tanimandi.

## 2026-11-25
- Test Yourself ozelligi tamamen kaldirildi: /test-yourself sayfasi, /api/analyze rotasi, ilgili i18n anahtarlari (testYourself, testYourselfDesc, analyze, analyzing, analysisError, analysisResult, enterRussianSentence), AnalyzedWord ve AnalysisResult tipleri ve Practice sayfasindaki baglanti silindi. Practice sayfasindaki Ozel Araclar bolumu SpeedType icin tek sutunlu yapiya guncellendi.
- SpeedType modunda test bitmeden yeniden baslatma (repeat) yapildiginda eski yazilan harflerin ve kelimelerin stillerinin ve ekstra karakterlerinin temizlenmeme hatasi giderildi; her tekrarda kelimeler ve harf durumlari tamamen sifirlanacak sekilde duzeltildi.
- SpeedType ve Yaris (Race) modlarinin arayuz metinleri uluslararasilastirma (i18n) sistemine baglandi; ayarlar sayfasindan arayuz dili Turkce veya Ingilizce secildiginde tum butonlar, etiketler, ipuclari ve sonuclar dinamik olarak secilen dilde gorunecek sekilde duzeltildi.
- SpeedType ve Yaris (Race) modlarinin arayuz metinleri uluslararasilastirma (i18n) sistemine baglandi; ayarlar sayfasindan arayuz dili Turkce veya Ingilizce secildiginde tum butonlar, etiketler, ipuclari ve sonuclar dinamik olarak secilen dilde gorunecek sekilde duzeltildi.
- Yaris (Race) modunda progress-fill cubugunun aniden %100 olma hatasi giderildi; kat edilen mesafeye gore harf ve kelime bazinda kademeli olarak artmasi saglandi.
- Yaris (Race) modunda hem oyuncu hem de rakip paneline canli progress-bar eklendi.
- Yaris (Race) modundaki dil secim listesinden kelime sayisi seviyeleri (1k, 5k, 10k) kaldirildi, sadece Rusca ve Ingilizce secenekleri birakildi.
- Yaris (Race) modunda progress-fill cubugunun aniden %100 olma hatasi giderildi; kat edilen mesafeye gore harf ve kelime bazinda kademeli olarak artmasi saglandi.
- Yaris (Race) modunda hem oyuncu hem de rakip paneline canli progress-bar eklendi.
- Yaris (Race) modundaki dil secim listesinden kelime sayisi seviyeleri (1k, 5k, 10k) kaldirildi, sadece Rusca ve Ingilizce secenekleri birakildi.
- SpeedType yazma alaninda ve Yaris (Race) modunda imlecin (caret) yukari kayma hatasi giderildi, kelimelerle ve harflerle dikey/yatay tam hizalamasi saglandi.
- Yaris (Race) konteynerinin flex dikey ortalama yapisi duzeltilerek kelimelerin kaymasi onlendi, yaris esnasinda satir kaydirma mantigi senkronize edildi.
- Odaklanilmamis (unfocused) blur durumundaki "Click here to focus" bildirim kapsulu MonkeyType stiliyle uyarlandi.
- SpeedType arkaplanlari sitenin genel tasarim sistemiyle (page-container, tema degiskenleri) esitlendi.
- SpeedType yazma alanina focus olunmadiginda metinlerin blurlu gozukmesi ve tiklandiginda odaklanmasi saglandi.
- SpeedType Yaris (Race) moduna gercek zamanli 1v1 cok oyunculu (multiplayer) eslesme, anlik rakip ilerlemesi ve sonuclar karsilastirmasi (SSE backend) eklendi.
- Test Yourself navbar'dan kaldirildi, Practice sayfasina bagimsiz bir buton olarak eklendi.
- SpeedType dil listesi (Russian/English 1k, 5k, 10k) olarak guncellendi.
- SpeedType'ta Rusca (ы, с, й, ц) harflerinin bosluk gerektirmeden yazilmasini engelleyen klavye (composition) hatasi giderildi.
- Yaris modundaki yapay zeka (bot) oyunculari tamamen kaldirildi.
- Yaris modundaki oyuncu isimleri hizalama hatalari, kaymis caret (imlec) ve gorunmemesi gereken input kutusu duzeltildi.
- SpeedTypeApp (.NET projesi) tasarimi, ses efektleri, MonkeyType 3 satir kaydirma mantigi, WPM hesaplamasi, Chart.js grafikleri ve Race moduyla birebir siteye aktarildi.
- Practice sayfasinda SpeedType ve Grammar Test ozel mod olarak ayristirildi.
- /speed-type rotasi uzerinden bagimsiz calisabilen tam ekran hiz testi sayfasi eklendi.

## 2026-11-18
- Multiple Choice sorularinda ipucu metnindeki hedef kelimenin rengi, cevap verilene kadar notr (gri), cevap verildikten sonra dogruysa yesil, yanlissa kirmizi olacak sekilde duzeltildi.
- Word Bank modunda tiklanarak yapilan kelime ekleme/cikarma islemlerine framer-motion ile akici animasyon geri getirildi.
- Multiple Choice (Cumle Ici) sorularinda ipucu cumlesindeki hedef kelimenin yesil vurgulanmasi saglandi.
- Word Bank (Cumle Kurma) moduna @dnd-kit ile surukle-birak ozelligi eklendi. Kelimeler artik istenilen siraya birakilabiliyor ve kendi aralarinda yer degistirebiliyor.
- Cihazinda Rusca ses paketi olmayan kullanicilar icin ResponsiveVoice tabanli yedek TTS sistemi eklendi.
- Ses paketi eksik oldugunda kullaniciya bildirim (toast) gosterilmesi saglandi.

## 2026-11-16
- Coktan Secmeli moduna ve Unite Testlerine "Cumle Ici Bosluk Doldurma" varyasyonu eklendi (%40 oraninda).
- Bosluk Doldurma alistirmalarinda, cevap kontrol edildiginde bosluk (___) alaninin dogru (yesil) veya yanlis (kirmizi) cevapla doldurulmasi saglandi.
- Mobilde unitelere hizli erisim icin "Uniteye Atlama" butonu ve pop-up'i eklendi.
- PC'de unitelere hizli erisim icin sol kenara (DeepSeek tarzi) hover ile acilan yan menu eklendi.

## 2026-11-14
- Practice sayfasindaki Baslat butonunun arkasindaki siyah/opak arka plan kaldirildi.
- Ana sayfadaki rehberin (Swiper) mobil cihazlarda da gorunmesi saglandi ve mobil tasarimi uyarlandi.

## 2026-11-14
- Ana sayfaya (sadece PC'de gorunecek) yeni baslayanlar icin Swiper rehberi eklendi.
- Practice sayfasindaki "Baslat" butonu, ekranin altina sabitlenerek (sticky) ve animasyon eklenerek daha gorunur hale getirildi.

## 2026-11-13
- Footer'dan FAQ linki kaldirildi.
- Gramer ornek aciklamalari (note) cift dilli hale getirildi (noteTr/noteEn).
- Mixed Mode icin "Modlari Sec" ozelligi eklendi, en az 2 mod secme zorunlulugu getirildi.
- Genel dil tutarliligi kontrol edildi.

## 2026-11-13
- Gramer mini alistirmalari sayfa icinden cikarilip pop-up (modal) seklinde gosterilmeye baslandi.
- Siteye ilk kez girenler icin FAQ yonlendirme katmani (onboarding) eklendi.
- Gramer sayfasinda arayuz dili Ingilizce secildiginde kalan Turkce metinler duzeltildi.

## 2026-10-30
- Kullanicilarin kilitli uniteleri onay vererek acmasini saglayan "Kilidi Asma" ozelligi eklendi.
- Uygulamanin nasil kullanilacagini anlatan detayli bir SSS (FAQ) sayfasi eklendi.
- Navbar'a FAQ linki eklendi.

## 2026-10-25
- Sayilar unitisindeki 101 kelimenin genel SRS Review havuzunu kilitlemesini onlemek icin, sayilar genel Review ve Bugunun Tekrari sayacindan cikarildi. (Sadece Practice modunda manuel calisilabilir).

## 2026-10-23
- Review ekranindaki Extra Words kartlarinda, kelimenin kendi anlami ve cumle baglami birbirinden ayrildi.
- Ekstra kelimeler icin sozluk yapisi eklendi.
- "Include All Words" secenegi guncellendi. Artik SRS zamanini sifirlamak yerine, ornek cumlelerde gecen ekstra kelimeleri de tekrar havuzuna dahil ediyor.
- Review sayfasinda "Include All Words" secenegi acikken kilitli unitelerin kelimelerinin gelmesi hatasi giderildi.
- Bugunun Tekrari sayaci sadece acik uniteleri hesaplayacak sekilde guncellendi.
- SRS Rating Guide metinlerine tekrar edilme zamanlari eklendi.
- Navbar'a ve "Include All Words" secenegine yardim (?) ikonlari eklendi.
- Bugunun Tekrari sayacinda kilitli/bitmemis unitelerin kelimelerinin sayilmasi hatasi duzeltildi.
- Eslestirme (Matching) modunda ekrana gelen kart sayisi sinirlandirildi (tek basina maks. 4, karisik modda 4-6 cift).
- Review sayfasina puanlama rehberi (?) yardim balonu eklendi (Tekrar, Zor, Iyi, Kolay aciklamalari).
- Review sayfasina "Tum Kelimeleri Dahil Et" toggle switch'i eklendi (kilitli unitelerin kelimeleri de tekrara dahil edilir).
- i18n: reviewHelp, againDesc, hardDesc, goodDesc, easyDesc, includeAllWords, includeAllWordsDesc, matchingLimitInfo anahtarlari eklendi.
- Tum alistirma tiplerinde (Speaking, Word Bank dahil) yanlis cevaplarin kaydedilmesi saglandi.
- Mistakes sayfasinin bos gelmesine neden olan render hatasi giderildi, "Yanlisin yok" ekrani eklendi.
- Kelime Bankasi (Word Bank) modunda noktalama isaretleri (., - vb.) kaldirildi.
- Kelimelerin secilme/silinme anina framer-motion ile akici surukleme animasyonu eklendi.
- Duolingo tarzi "Kelime Bankasi / Cumle Kurucu" (Word Bank) alistirma modu eklendi.
- Karisik moda kelime bankasi sorulari dahil edildi.

## 2026-10-21
- Seslendirme (TTS) ve Dinleme alistirmalarindaki 1 saniyelik baslangic gecikmesi giderildi (Sesler onceden yukleniyor).
- Practice sayfasindaki unite secim dropdown'inin soru sayisi ile cakismasi (z-index ve arka plan) duzeltildi.
- Konusma (Speaking) modunda sayilarin (numberValue) dogru taninmasi icin metin normalizasyonu eklendi.
- Practice sayfasina soru sayisi secimi (10-50) eklendi.
- Konusma (Speaking) modu eklendi (Web Speech API ile mikrofonla telaffuz kontrolu).
- Karisik moda Konusma sorulari da dahil edildi.

## 2026-10-19
- Bosluk Doldurma (Fill in the Blank) alistirmalarinda hedef kelimenin Rusca cumleden silinmemesi hatasi giderildi.

## 2026-10-19
- Renk gorsellerinin (hexCode) alistirma ve testlerde cevabi ele vermesi engellendi, sadece ders ve review'da gosteriliyor.
- Bosluk doldurma (fillBlank) algoritmasindaki bosluksuz soru uretme hatasi giderildi.
- Coklu unite secimlerinde sorularin unitelere gore adil dagitilmasi saglandi (orn: Sayilar + Renkler secilirse esit soru gelir).

## 2026-10-18
- PWA (Progressive Web App) destegi eklendi (manifest.json ve Service Worker).
- Uygulama artik mobil cihazlara uygulama olarak eklenebilir.
- README.md Ingilizce olarak yeniden yazildi ve canli demo linki eklendi.

## 2026-10-18
- Veri yedekleme (JSON export) ve geri yukleme (JSON import) ozelligi eklendi.
- Ayarlar sayfasina "Veri Yonetimi" bolumu eklendi.

## 2026-10-18
- Ev, Sehir, Kiyafetler ve Vucut uniteleri eklendi.
- Genitif, Datif, Enstrumantal ve Fiil Aspekti gramer notlari eklendi.
- A1 seviyesi icerik genisletmesi tamamlandi.

## 2026-10-18
- Mistakes (Yanlislar) sayfasinda erken bitme hatasi duzeltildi.
- Unite detay sayfasindaki "Alistirma" butonu kaldirildi (ana menudeki Practice sayfasi yeterli oldugu icin).
- Unite akisi Ders -> Test -> Tekrar olarak guncellendi.

## 2026-10-18
- Gramer notlarindaki mini alistirmalarin sorulari ve siklar iki dilli hale getirildi.
- Arayuz dili Ingilizce secildiginde gramer sorulari artik Ingilizce geliyor.

## 2026-10-17
- Uniteler arasi dogrusal ilerleme (linear progression) eklendi.
- Bir unite bitmeden (testi gecilmeden) sonraki unite kilitli kaliyor.
- Kilitli uniteler ana sayfada kilit ikonuyla ve soluk gosteriliyor.
- Kilitli uniteye URL uzerinden girilmesi engellendi.

## 2026-10-17
- Practice sayfasindaki unite secicide, dersi tamamlanmamis kilitli uniteler de gorsel olarak listelendi.

## 2026-10-17
- Practice sayfasindaki coklu unite secimi ve kart tasarimi (UI) duzeltildi.

## 2026-10-17 (Faz 7.5)
- Practice sayfasindaki unite secici, coklu secim (multi-select) yapilabilir hale getirildi.
- Karisik Mod (Mixed Mode) arayuzu eklendi ve 4 soru tipini rastgele harmanlayacak sekilde guncellendi.

## 2026-10-17
- Oyunlastirma (XP, Seri, Istatistik) tamamen kaldirildi.
- Yiyecek, Hobiler, Hava Durumu ve Zaman uniteleri eklendi.
- Bulunma Hali ve Gelecek Zaman gramer notlari eklendi.

## 2026-10-17 (Faz 6.6)
- Unite icinde Ders tamamlanmadan Alistirma, Test ve Tekrar kisimlarina gecis kilitlendi.
- Unite icine "Tekrar" (Review) asamasi eklendi.
- Genel Review sayfasi artik sadece dersi tamamlanmis unitelerin kelimelerini gosteriyor.
- Practice sayfasindaki unite secici, sadece dersi tamamlanmis uniteleri listeliyor.

## 2026-10-17 (Faz 6.5.1)
- Renk unitisindeki kelime kartlarina gorsel renk kutulari eklendi.

## 2026-10-17 (Faz 6.5)
- Yeni unitelerde Test ve Alistirma butonlarinin calismama hatasi giderildi.
- Unite testleri artik sadece coktan secmeli (multipleChoice) sorulardan olusuyor.
- Gramer testleri 8 soruya cikarildi, gecme esigi %75 (6/8) olarak ayarlandi.
- Renk unitisine hexCode alanlari eklendi, gorsel renk kutulari eklendi.

## 2026-10-17 (Faz 6)
- Renkler, Aile, Temel Fiiller ve Temel Sifatlar uniteleri eklendi.
- Isimlerde Cogul, Sifat Uyumu, Belirtme Hali ve Gecmis Zaman gramer notlari eklendi.
- Yeni uniteler ve gramer notlari birbirine baglandi.

## 2026-10-16 (Faz 5.1)
- Turkce telaffuz alanlari (pronunciationTr) kaldirildi.
- Telaffuz artik her zaman Ingilizce gosteriliyor (arayuz ve ceviri dilinden bagimsiz).
- пожалуйста ve повторите пожалуйста telaffuzlari duzeltildi.

## 2026-10-16 (Faz 5)
- Gramer modulu eklendi.
- grammarProgress tablosu Dexie semasina eklendi.
- 4 gramer notu eklendi: cinsiyet, zamirler, olmak fiili, simdiki zaman.
- /grammar ve /grammar/[id] sayfalari olusturuldu.
- Navbar'a Gramer sekmesi eklendi.
- Ana sayfaya Gramer karti eklendi.
- Unite detayina "Ilgili Gramer" bolumu eklendi.

## 2026-10-16 (Faz 4.8.1)
- Bosluk doldurmada ipucu cumlesi artik soru asamasinda da gosteriliyor.

## 2026-10-16 (Faz 4.8)
- Eslestirmede Rusca kelimeye tiklayinca otomatik seslendirme duzeltildi.
- Sayilar unitisi 0-100 arasi tam listeye genisletildi (101 sayi).
- Bosluk doldurmada soru hint'i duzeltildi: tam cumle cevirisi ve {cevap} vurgusu.

## 2026-10-16 (Faz 4.7)
- Ayarlara telaffuz goster/gizle secenegi eklendi.
- Seslendirme butonu eklendi (ders, review, alistirma, test).
- Seslendirme sadece sorularda gosteriliyor, cevaplarda yok.
- Eslestirmede Rusca kelimeye tiklayinca otomatik seslendirme eklendi.
- Practice sayfasinda oturum baslayinca unite secici gizleniyor.
- Sayilar unitisi siralama duzeltildi (0-100 artan).
- Sayi kartlarinin sag ust kosesine sayisal deger rozeti eklendi.

## 2026-10-16 (Faz 4.6)
- Alistirma ve testte telaffuz sizintisi giderildi (sadece cevap sonrasi gosteriliyor).
- Alfabe unitisine Kiril alfabesinin 33 harfinin tamami eklendi.
- Selamlasma unitisine 10+ yeni ifade eklendi.

## 2026-10-16 (Faz 4.5)
- Alfabe unitisinde Alistirma/Test butonlari gizlendi.
- Alistirma ve Test farki netlestirildi (esik + uniteyi tamamlama).
- /practice sayfasina unite filtresi eklendi.
- Coktan secmeli sorulara ters yon destegi eklendi (%70 RU->EN, %30 EN->RU).
- Icerige pronunciationTr ve pronunciationEn alanlari eklendi.
- Selamlasma ve sayilar unitelerine telaffuzlar yazildi.
- Telaffuz ders, alistirma, test ve kart ekranlarinda gosteriliyor.

## 2026-10-16 (Faz 4)
- Unite akisi eklendi: Ders -> Alistirma -> Test.
- Ilerleme takibi (progress tablosu aktif kullanima alindi).
- Ana sayfaya genel ilerleme cubugu eklendi.
- Unite kartlarina durum rozetleri eklendi.
- Test modu eklendi (/unit/[id]/test), 10 soruluk, gecme esigi %80.
- Unite alistirma sayfasi eklendi (/unit/[id]/practice).
- Alistirma geri bildirimleri dogru/yanlis cevabin anlamini da gosteriyor.
- Sayilar unitesi 0-100 araligina genisletildi (35 kelime).

## 2026-10-16 (Faz 3.5)
- mistakes tablosu Dexie semasina eklendi.
- Yanlis cevaplar kalici olarak kaydediliyor.
- Bir soruyu bir kez dogru yapinca listeden dusuyor.
- /practice/mistakes sayfasi eklendi.
- Ana sayfa ve alistirma sayfasina "Yanlislarim" kartlari eklendi.
- Ayarlara "Yanlislari Temizle" butonu eklendi.

## 2026-10-16 (Faz 3)
- Sayilar unitesi eklendi (unit-02-numbers.json).
- Web Speech API ile TTS destegi eklendi (lib/tts.ts).
- Alistirma motoru eklendi (lib/exercises.ts).
- Alistirma sayfasi eklendi (/practice) — coktan secmeli, bosluk doldurma, eslestirme, dinleme.
- Ana sayfaya Alistirmalar karti eklendi.
- Navbar'a Alistirma linki eklendi.
- i18n anahtarlari genisletildi.

## 2026-10-16 (Faz 2)
- Unite basliklari arayuz diline baglandi (titleTr / titleEn).
- Selamlasma unitesi eklendi (unit-01-greetings.json, 12 kelime).
- Basit SM-2 tabanli SRS motoru eklendi (lib/srs.ts).
- Kelime karti tekrar ekrani eklendi (/review).
- Ana sayfaya "Bugunun Tekrari" karti eklendi.
- i18n anahtarlari genisletildi.
- Navbar'a Tekrar linki eklendi.
- Dexie reviews tablosu yardimci fonksiyonlari eklendi (lib/reviews.ts).

## 2026-10-16 (Faz 1.5)
- Arayüz dili (tr/en) desteği eklendi.
- Çeviri dili (tr/en) seçimi eklendi.
- İçerik formatı tr ve en alanlarını destekleyecek şekilde güncellendi.
- Ayarlar sayfasına dil seçimleri eklendi.
- Kelime kartlarında seçili çeviri dili gösteriliyor, eksikse diğer dile düşüyor.
- lib/i18n.ts ve lib/lang-context.tsx oluşturuldu.
- Footer bileşeni ayrıldı (i18n desteği için).
- README.md'ye Diller bölümü eklendi.

## 2026-10-16
- Proje iskeleti kuruldu (Next.js 15, TypeScript, Tailwind CSS).
- Dexie veritabanı şeması eklendi (items, reviews, progress, settings).
- Alfabe ünitesi (unit-00-alphabet.json) eklendi (12 harf).
- Ana sayfa, ünite detay sayfası ve ayarlar sayfası oluşturuldu.
- Tema yönetimi eklendi (açık/koyu mod, localStorage ile kalıcı).
- Navbar eklendi (logo, ana sayfa, ayarlar, tema geçişi).
- start.bat ve start.sh ile tek tıkla başlatma eklendi.
- README.md ve CHANGELOG.md oluşturuldu.
