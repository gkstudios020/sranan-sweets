# Sranan Sweets

Start de winkel vanuit deze map met Node.js 24 of hoger:

    node bestelserver.cjs

Open http://127.0.0.1:8765/. De catalogus en de cakebouwer werken ook als statische pagina's. De bestelserver bewaart afspraken en klantgegevens in SQLite. Zonder geconfigureerde bestelserver toont het mandje dat online bestellen gesloten is.

## Bestellen op de productieomgeving

- Stel `BAKERY_URL` in op de publieke HTTPS-URL van de server. Gebruik `BAKERY_DB` voor een persistente, afgeschermde SQLite-locatie met back-ups. `PORT` en `BIND` bepalen waar het proces luistert. Zet de server achter HTTPS en sluit de privéschijf uit van statische publicatie.
- Stel `BAKERY_EMAIL` in voor de bakkerij, `BAKERY_SENDER` voor de geverifieerde Brevo-afzender, `BAKERY_PICKUP` voor het afhaaladres en `BREVO_API_KEY` als servergeheim. De bestelbevestiging en het bericht aan de bakkerij worden afzonderlijk bijgehouden. De nieuwsbrief gebruikt zijn eigen Brevo-formulier.
- Stel `MOLLIE_API_KEY` bij Mollie in als servergeheim. De aanbetaling is standaard 25% vanaf €100. Wijzig dit via `BAKERY_DEPOSIT_PERCENT` en `BAKERY_DEPOSIT_FROM_CENTS`. De server bevestigt een aanbetaling via de providerstatus. Test met Mollie-testgegevens en een eigen mailadres vóór je de livegegevens gebruikt.
- De week loopt van maandag tot en met zondag in Amsterdam. De capaciteit is twintig bestellingen per afhaalweek. `BAKERY_PAUSED=1` pauzeert nieuwe bestellingen. `BAKERY_UNAVAILABLE` accepteert product-ID's en `BAKERY_CLOSED` accepteert datums, beide gescheiden door komma's. De spoedlink opent een e-mail voor overleg over een toeslag van 15%.
- `BAKERY_DISCOUNTS` accepteert een JSON-object met unieke codes en per code `percent` (5, 10 of 15), `from` en `until` (ISO-datums). Een code geldt maximaal een kalendermaand en wordt centraal gereserveerd bij afrekenen.
- Met servergeheim `BAKERY_ADMIN_PASSWORD` is `/dashboard.html` alleen voor de eigenaar toegankelijk met gebruikersnaam `bakkerij`. Daar kan zij bestellingen zien, cakes uitzetten en bestellen pauzeren. Deze keuzes vervangen de startwaarden uit de omgevingsvariabelen. Gebruik het dashboard via HTTPS. Automatische facturatie wacht op de geverifieerde bedrijfs- en btw-gegevens. De checkout verstuurt een bestelbevestiging en meldt een factuuraanvraag aan de bakkerij. Er worden geen klantgegevens uit de vroegere browsertest geïmporteerd.
- De prijzen voor drie plakken zijn afgeleid van de catalogusprijs en afgerond op hele euro's. Controleer die bedragen, productinformatie en de bestelinformatie met de bakkerij vóór commerciële ingebruikname.

## Beelden

De warme keuken, het doosje en de catalogus zijn conceptbeelden uit de ingebouwde ImageGen-tool. Gebruik voor de echte winkel beelden van haar eigen keuken en gebak. Het doosje gebruikt een CSS-animatie met perspectief die de illustratie onthult. Bij minder beweging wordt de illustratie direct zichtbaar.

## Cakebouwer

Open http://127.0.0.1:8765/cake.html of kies **Maak je eigen cake** in de winkel. De lokaal meegeleverde Three.js-versie is r180, onder MIT-licentie. Het model morpht tussen een ronde cake, een langwerpige cake en een hogere regenboogcake. Beslag, smaak, vulling, glazuur en topping worden bij de bestelling bewaard. Met **Zonder 3D** gebruik je dezelfde formuliervelden. Bij een browser zonder WebGL 2 is er een vereenvoudigde weergave.

De bestelling bewaart de keuzes bij de orderregel. Verschillende samenstellingen blijven apart op de baklijst. Een definitieve configurator vraagt goedgekeurde combinaties, prijzen, allergeneninformatie en beelden van het echte assortiment.

### Keukenscène en camera

Sleep met muis of vinger rond de cake. Met toetsenbordfocus op de scène werken de pijltjestoetsen. **Film 360°** draait één rondje in twaalf seconden en stopt daarna vanzelf. **Scherptediepte** gebruikt de dieptebuffer van Three.js om de focus bij de cake te houden. Het effect laadt pas na inschakelen.

De tijdelijke keuken staat in `kitchen-scene.js` en de tijdelijke cakevormen staan in `cake-model.js`. Vervang ze onafhankelijk van elkaar. Houd bij een GLB-export uit Blender de cake gecentreerd, met de onderkant op Y=0 en vergelijkbare afmetingen. Laat het cakemodel de huidige `setRecipe`- en `update`-interface gebruiken om keuzes en morphs te behouden. Camera, bediening en optionele scherptediepte staan in `cake-viewer.js` en `cake-dof.js`.

## Keukenfilm en regenwoud

Via de site kun je een optionele 3D-keukenfilm openen. De film duurt twaalf seconden en toont beslag, oven en de gekozen afwerking. Via `keukenfilm.html` kan iedereen de voorbeeldcake bekijken. Bij een bevestigde samengestelde cake opent de link op de bestelpagina de video met die afwerking. De stoomregelaar bewaart een lokale weergavevoorkeur.

De strook op de homepage gebruikt een met ImageGen gegenereerde compositie van abstracte palmwaaiers en bladnerven uit een regenwoudconcept voor Suriname. De illustratie krijgt een kleine scrollbeweging. Bij minder beweging blijft het kunstwerk stil.

De cakebouwer heeft vier maten (Small, Medium, Groot en Extra groot) met eigen prijzen, schaal en camerakadrering. Eerdere orders met ‘Standaard’ en ‘Groot’ blijven leesbaar. Surinaamse bojo staat ook in de cakebouwer als lage rechthoekige variant.

## Assortiment, werktafel en nieuwsbrief

De twaalf productpagina’s hebben een eigen titel, beschrijving en serveersuggestie. De sitemap bevat de homepage, het assortiment, producten, plakken en afhaalinformatie. Bestelstatus en beheer blijven buiten de index. Receptdetails, allergenen en verkoopprijzen volgen na goedkeuring.

De cakebouwer gebruikt batches van hetzelfde 3D-model. De tafel en het camerastandpunt reageren op 1 tot 20 cakes of doosjes. Elk doosje toont drie plakken op het bord. Dit is onafhankelijk van de beschikbare afhaalcapaciteit. De lichtkeuze geldt voor de keuken. Het kleurenpalet in het navigatiemenu geldt sitebreed en kan per nieuw bezoek en elk halfuur wisselen.

De nieuwsbriefknop leidt naar het openbare Brevo-formulier met de lijst **Sranan Sweets · Nieuwsbrief** en het sjabloon **Sranan Sweets · Bevestig je inschrijving**. De bedankmail is zelf de bevestigingsmail. Brevo voegt iemand pas toe nadat die de bevestigingslink heeft gebruikt.

## Cake Maker

`cake-maker.html` is de speelkeuken. De bestelbouwer staat op `cake.html`. Een gedeelde cakelink bewaart de vorm, versiering en eventuele naam of makersprofiel in de URL. De ontvanger kan dezelfde fantasiecake openen en remixen.

`cake-gallery.html` toont maximaal twintig ontwerpen uit de huidige browser. De opslag is lokaal. De knop voor delen opent de deelopties van het apparaat of een berichtconcept in WhatsApp of X. De afbeelding kan ook worden gedownload om zelf te plaatsen.

## 3D-bakkerij

Start de lokale webserver uit deze README en open `bakkerij.html`, of kies **Kom binnen** op de homepage. De wandeling gebruikt Three.js r187 met WebGPU en een WebGL2-terugval. Voeg `?webgl` toe aan de URL om die terugval te testen. Met de instelling voor minder beweging springt de camera direct naar het keukenblad.

De twee draaibare cakes zijn procedurele modellen op basis van de referentiefoto’s. De materialen voor het hout en de keramieken pot komen van Poly Haven ([luiken](https://polyhaven.com/a/wood_shutter), [werkblad](https://polyhaven.com/a/wood_table_worn), [pot](https://polyhaven.com/a/ceramic_pot)). De [bananenplant](https://tevy.dev/models/banana-plant) komt van Tevy. De vier externe assets zijn CC0.

## Online familietest

[Zet de familietest op Render klaar](https://render.com/deploy?repo=https%3A%2F%2Fgithub.com%2Fgkstudios020%2Fsranan-sweets). Het Blueprint-bestand `render.yaml` kiest één Node Starter-webservice in Frankfurt met een persistente schijf van 1 GB voor de testbestellingen. De applicatie gebruikt automatisch de externe HTTPS-URL die Render aan de service toewijst. De gebruikersnaam voor het beheer is `bakkerij`. Render genereert het wachtwoord.

Vul tijdens de aanmaak deze waarden rechtstreeks in Render in:

| Variabele | Inhoud |
| --- | --- |
| `BAKERY_TEST_EMAILS` | E-mailadres van je moeder en eventuele andere testers. Scheid meerdere adressen met komma’s. |
| `BAKERY_EMAIL` | Inkomend e-mailadres waar de bakkerij een kopie van bestellingen krijgt. |
| `BAKERY_SENDER` | Gecontroleerde afzender voor transactionele mail in Brevo. |
| `BREVO_API_KEY` | Brevo API-sleutel voor echte bezorging van de mail met **[TEST]** in het onderwerp. |
| `MOLLIE_API_KEY` | Mollie-testsleutel die begint met `test_`. |

De afhaalvermelding in de mail is standaard **Afhaalpunt voor de familietest**. Voor een Mollie-proefbetaling kies je een mandje van minimaal €100. Bij een succesvol afgeronde testbetaling verandert de bestelling in bevestigd. De bevestiging en de bakkerijmail gaan alleen naar het uitgenodigde klantadres en de ingestelde bestelinbox.

Deel het HTTPS-adres van de Render-service met de testers. De GitHub Pages-site blijft beschikbaar voor het bekijken van de winkel. Begin voor echte verkoop met een aparte configuratie en een lege productiedatabase.

## Dieet- en allergeneninformatie

Voeg per product in `shopProducts` in `cake-options.js` een `dietary`-object toe zodra de bakkerij de gegevens heeft gecontroleerd. De velden zijn `verified` (true), `vegan`, `vegetarian`, `glutenFree`, `ingredients` (lijst), `allergens` (lijst) en `crossContact` (tekst). Laat onbevestigde kenmerken weg. Alleen bevestigde kenmerken verschijnen in de dieetfilters. Eigen samenstellingen kunnen andere ingrediënten, toevoegingen en kruisbesmettingsrisico’s hebben.
