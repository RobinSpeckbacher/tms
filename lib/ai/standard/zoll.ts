/**
 * Customs basics that come with the app. Checked against the linked official
 * pages in December 2026. Editing a text replaces it in the database the next
 * time the knowledge base is used.
 */
const STAND =
  "Stand: Dezember 2026. Orientierung für die Disposition, keine Rechtsberatung. Im Einzelfall entscheidet das Zollamt.";

const documents = [
  {
    slug: "ausfuhr",
    title: "Zoll-Grundwissen: Ausfuhr aus der EU",
    content: `Ausfuhrverfahren (Export in ein Drittland)
Das Ausfuhrverfahren ist grundsätzlich zweistufig. Zuerst wird die Ware bei der Ausfuhrzollstelle elektronisch angemeldet und gestellt. Danach wird sie bei der Ausgangszollstelle an der Außengrenze vorgeführt.

Ausfuhrbegleitdokument (ABD)
Mit der Überlassung stellt die Ausfuhrzollstelle das Ausfuhrbegleitdokument aus. Es begleitet die Ware bis zur Ausgangszollstelle. Der Fahrer darf ohne ABD nicht zur Grenze losfahren, wenn eine elektronische Ausfuhranmeldung nötig ist. Die MRN (Movement Reference Number) ist die eindeutige Nummer der Zollanmeldung.

Wertgrenzen in Österreich
Bis 3.000 Euro Warenwert und ohne Verbote oder Beschränkungen kann die Ware direkt bei der Ausgangszollstelle gestellt und angemeldet werden (einstufiges Verfahren). Bis 1.000 Euro ist bei kommerziellen Waren eine mündliche Anmeldung bei der Ausgangszollstelle möglich, ebenfalls nur ohne Verbote und Beschränkungen.

Ausgangsbestätigung
Nach dem Austritt stellt die Ausfuhrzollstelle eine Ausfuhranzeige aus. Sie bestätigt, dass die Ware das Zollgebiet verlassen hat. Der Exporteur braucht sie als Nachweis. Fehlt sie, sollte die Spedition klären, ob das ABD an der Grenze wirklich vorgelegt wurde.

Vor der Abfahrt prüfen
Liegt das ABD vor? Stimmen Warenmenge, Packstücke und Gewicht mit der Ladung überein? Ist die geplante Grenzstelle bekannt? Sind Genehmigungen nötig, zum Beispiel für Dual-Use-Güter?

Quelle: https://www.usp.gv.at/themen/aussenwirtschaft/ausfuhr-von-waren/ausfuhrverfahren.html`,
  },
  {
    slug: "versandverfahren",
    title: "Zoll-Grundwissen: Versandverfahren T1 und T2 (NCTS)",
    content: `Zweck
Im Versandverfahren wird Ware unter Zollüberwachung zwischen zwei Orten befördert, ohne dass unterwegs Abgaben anfallen. Die Anmeldung läuft elektronisch über das System NCTS.

T1, externes Versandverfahren
T1 gilt für Nicht-Unionswaren, also Ware, die in der EU noch nicht verzollt ist. Typischer Fall: Import über einen Seehafen, Verzollung erst am Empfangsort.

T2, internes Versandverfahren
T2 gilt für Unionswaren, die in der EU starten und enden, aber durch ein Land des gemeinsamen Versandverfahrens fahren. Typischer Fall: Österreich nach Italien oder Frankreich durch die Schweiz. Die Ware behält ihren Status als Unionsware.

Länder des gemeinsamen Versandverfahrens
EU-Staaten, Schweiz, Liechtenstein, Norwegen, Island, Türkei, Nordmazedonien, Serbien, Vereinigtes Königreich, Ukraine, Georgien sowie seit 1. November 2025 Moldau und Montenegro.

Sicherheit
Der Inhaber des Verfahrens muss für die möglichen Abgaben eine Sicherheit leisten. Zugelassene Wirtschaftsbeteiligte können eine Ermäßigung bekommen.

Pflichten unterwegs und am Ziel
Ware und Versandbegleitdokument (VBD) müssen innerhalb der gesetzten Frist unverändert bei der Bestimmungszollstelle gestellt werden. Zollverschlüsse (Plomben) dürfen nicht verletzt werden. Verantwortlich ist der Inhaber des Verfahrens, aber auch der Beförderer und der Empfänger, wenn sie wissen, dass die Ware im Versandverfahren ist.

Häufiger teurer Fehler
Ware mit T1 darf nicht einfach beim Empfänger abgeladen werden, solange das Verfahren nicht bei der Bestimmungszollstelle oder einem zugelassenen Empfänger beendet ist. Sonst können Zoll und Einfuhrumsatzsteuer entstehen, auch für den Frächter.

Bei Problemen
Plombe beschädigt, Unfall, Umladung oder Frist nicht zu halten: sofort die nächste Zollstelle und den Inhaber des Verfahrens verständigen, nichts eigenmächtig öffnen oder umladen.

Quelle: https://www.usp.gv.at/themen/aussenwirtschaft/ausfuhr-von-waren/versandverfahren.html`,
  },
  {
    slug: "tir-ata",
    title: "Zoll-Grundwissen: Carnet TIR und Carnet ATA",
    content: `Carnet TIR
Das Carnet TIR ist ein internationales Zollpapier für den Straßentransport unter Zollverschluss, mit Bürgschaft. Es kann verwendet werden, wenn der Transport in einem EU-Staat beginnt oder endet und durch mindestens ein Drittland führt, oder wenn er in einem Drittland beginnt oder endet. Die Ware wird ohne Umladung in zollsicher verschlossenen Fahrzeugen oder Containern befördert, das Fahrzeug muss dafür zugelassen sein. Für reine Transporte innerhalb der EU wird es nicht verwendet.
In Österreich gibt die AISÖ (Arbeitsgemeinschaft Internationaler Straßenverkehrsunternehmer Österreichs) das Carnet TIR aus und bürgt dafür. Zusätzlich ist in der EU eine elektronische Anmeldung (NCTS-TIR) nötig.

Carnet ATA
Das Carnet ATA ist für die vorübergehende abgabenfreie Einfuhr, zum Beispiel Messegut, Warenmuster oder Berufsausrüstung. Es ist ein Jahr gültig. In Österreich stellt es die Außenwirtschaftsabteilung der Wirtschaftskammer des Bundeslandes aus, der Antrag läuft elektronisch. Seit 1. Juni 2026 wird das Carnet in den EU-Staaten, Norwegen, England und der Schweiz elektronisch abgewickelt.
Die Ware muss wieder ausgeführt werden. Soll sie im Zielland verkauft werden oder dort bleiben, ist eine normale Einfuhr nötig.

Unterschied
TIR betrifft den Transportweg unter Zollverschluss. ATA betrifft die vorübergehende Verwendung der Ware im Zielland.

Quellen: https://www.usp.gv.at/themen/aussenwirtschaft/ausfuhr-von-waren/versandverfahren.html und https://www.usp.gv.at/aussenwirtschaft/zoelle/zollpapiere-allgemeines.html`,
  },
  {
    slug: "einfuhr-ics2",
    title: "Zoll-Grundwissen: Einfuhr in die EU, ICS2 und CBAM",
    content: `Ablauf der Einfuhr
Vor der Ankunft wird die Eingangsanmeldung (ENS) abgegeben. An der Grenze wird die Ware gestellt. Danach folgt entweder die Überführung in den freien Verkehr (Verzollung) oder ein anderes Verfahren wie Versand (T1) oder Zolllager. Erst nach der Überlassung durch den Zoll darf über die Ware frei verfügt werden.

Eingangsanmeldung ENS im System ICS2
Im Straßenverkehr muss die ENS spätestens eine Stunde vor Ankunft bei der ersten Eingangszollstelle der EU vorliegen. Zuständig ist grundsätzlich der Beförderer, also der Frächter. Er kann einen Vertreter beauftragen. Auch Waren, die nur durch die EU durchgeführt werden, brauchen eine ENS. ICS2 gilt seit September 2025 auch für die Straße. Für die ENS werden unter anderem genaue Warenbeschreibung, 6-stelliger HS-Code sowie Versender und Empfänger gebraucht. Diese Daten schon mit dem Auftrag anfordern.

Üblicherweise nötige Unterlagen
Handelsrechnung, Packliste, CMR-Frachtbrief, Zolltarifnummer, Ursprungsnachweis für einen ermäßigten Zollsatz, EORI-Nummer des Importeurs, je nach Ware Genehmigungen oder Veterinär- und Pflanzenschutzzeugnisse.

Zoll und Einfuhrumsatzsteuer
Der Zollsatz hängt von Zolltarifnummer, Ursprung und Zollwert ab. Dazu kommt die Einfuhrumsatzsteuer. Zollsätze stehen im TARIC der EU.

Kleinsendungen seit 1. Juli 2026
Die Zollbefreiung für Sendungen bis 150 Euro ist weggefallen. Für Onlinehandel an Privatpersonen gilt übergangsweise ein Pauschalzoll von 3 Euro je Warenposition, bis 1. Juli 2028. Lieferungen zwischen Unternehmen werden nach dem normalen Zolltarif verzollt.

CBAM (CO2-Grenzausgleich)
Seit 1. Jänner 2026 gilt die endgültige Phase. Betroffen sind Zement, Eisen und Stahl, Aluminium, Düngemittel, Strom und Wasserstoff. Wer mehr als 50 Tonnen CBAM-Waren einführt, braucht den Status als zugelassener CBAM-Anmelder. Die Mengenschwelle gilt nicht für Strom und Wasserstoff. Bei solchen Waren den Importeur vor dem Transport nach seinem CBAM-Status fragen.

Quellen: https://taxation-customs.ec.europa.eu/customs-4/customs-security/import-control-system-2-ics2-0_en , https://taxation-customs.ec.europa.eu/carbon-border-adjustment-mechanism/cbam-definitive-regime_en , https://trade.ec.europa.eu/access-to-markets/en/news/eu-applies-eu3-customs-duty-item-low-value-e-commerce-consignments`,
  },
  {
    slug: "ursprung",
    title: "Zoll-Grundwissen: Ursprungsnachweise EUR.1, REX und A.TR",
    content: `Wozu ein Präferenznachweis dient
Mit einem Präferenznachweis zahlt der Käufer im Partnerland weniger oder keinen Zoll. Er ist nur möglich, wenn es ein Abkommen gibt und die Ware dessen Ursprungsregeln erfüllt. Ob das so ist, weiß nur der Exporteur oder Hersteller. Die Spedition darf den Ursprung nicht selbst annehmen.

EUR.1
Die Warenverkehrsbescheinigung EUR.1 wird vom Ausführer ausgefüllt und vom Zoll bestätigt (Stempel in Feld 11). Sie ist unabhängig vom Warenwert möglich.

Ursprungserklärung auf der Rechnung
Bei den wichtigsten europäischen Partnerländern kann jeder Ausführer bis 6.000 Euro Warenwert eine Ursprungserklärung auf der Rechnung abgeben, ohne Zollstempel. Die Grenze hängt vom Abkommen ab.

Ermächtigter Ausführer
Mit dieser Bewilligung sind Ursprungserklärungen ohne Wertgrenze möglich, ebenso A.TR ohne Mitwirkung des Zollamts.

REX (Registrierter Ausführer)
Bei neueren Abkommen gilt die Erklärung zum Ursprung. Bis 6.000 Euro kann sie jeder EU-Ausführer abgeben, darüber braucht er eine REX-Nummer. Die Registrierung ist einmalig und läuft in Österreich über das USP.

A.TR für die Türkei
Die A.TR gilt nur in der Zollunion EU–Türkei. Sie bestätigt, dass die Ware im freien Verkehr ist, nicht ihren Ursprung. Sie braucht eine Bestätigung des Zolls, eine Vereinfachung für Kleinsendungen gibt es nicht. Agrarwaren sowie Kohle- und Stahlerzeugnisse fallen nicht darunter, dort ist eine EUR.1 der übliche Nachweis.

Nicht verwechseln
Ein Ursprungszeugnis der Wirtschaftskammer ist ein nichtpräferenzieller Nachweis. Es bringt keinen Zollvorteil.

Quelle: https://www.wko.at/aussenwirtschaft/praeferenznachweise`,
  },
  {
    slug: "schweiz-uk",
    title: "Zoll-Grundwissen: Schweiz (Passar) und Großbritannien (GVMS)",
    content: `Schweiz: Grundsätzliches
Die Schweiz ist nicht in der EU-Zollunion. Jede Lieferung braucht eine Ausfuhranmeldung in der EU und eine Einfuhranmeldung in der Schweiz. Liechtenstein gehört zum Schweizer Zollgebiet. Für Fahrten durch die Schweiz mit Unionsware wird meist ein T2 verwendet.

Schweiz: neues System Passar
Passar löst das System e-dec ab. Die Ausfuhr aus der Schweiz läuft bereits über Passar. Für die Einfuhr ist die letzte Anmeldung in e-dec am 30. September 2027 möglich, danach nur noch in Passar. Firmen müssen sich bis 31. März 2027 im ePortal registrieren.
Für jeden Grenzübertritt ist bei Passar eine Transportanmeldung nötig, die mit den Warenanmeldungen verknüpft ist, und zwar genau eine pro Fahrzeug. Die Anmeldung wird beim Grenzübertritt aktiviert, zum Beispiel mit der App Activ. Welche Grenzstelle und welcher Verzollungspartner schon Passar nutzt, vor der Fahrt klären.

Großbritannien: GMR
Für Fähren und Häfen mit dem System GVMS braucht jede Fahrt eine Goods Movement Reference (GMR), von der EU nach Großbritannien und zurück. Die GMR fasst die Zollnummern aller Sendungen am Fahrzeug zusammen und muss vor der Ankunft im Abfahrtshafen vorliegen. Ohne gültige GMR wird der LKW nicht verladen.

Großbritannien: Sicherheitsanmeldung
Seit 31. Jänner 2025 ist für Einfuhren aus der EU nach Großbritannien eine Eingangsanmeldung (Entry Summary Declaration) nötig. Verantwortlich ist der Beförderer. Er kann Dritte beauftragen.

Nordirland
Für Nordirland gelten eigene Regeln. Bitte im Einzelfall beim Zollagenten nachfragen.

Quellen: https://www.bazg.admin.ch/de/passar-einfuhr , https://www.bazg.admin.ch/de/roadmap-passar-2-und-3 , https://www.gov.uk/guidance/get-a-goods-movement-reference`,
  },
  {
    slug: "eori-vertretung",
    title: "Zoll-Grundwissen: EORI-Nummer, Vertretung und Haftung",
    content: `EORI-Nummer
Wer in der EU gewerblich mit dem Zoll zu tun hat, zum Beispiel als Importeur, Exporteur oder Anmelder, braucht eine EORI-Nummer. In Österreich erfolgt die Registrierung selbst über das Portal Zoll: Firmen steigen über das USP ein, Einzelunternehmen und natürliche Personen über FinanzOnline. Pro Unternehmen gibt es eine EORI-Nummer.

Direkte Vertretung
Der Vertreter handelt im Namen und für Rechnung des Kunden. Anmelder und Zollschuldner ist der Kunde. Das ist der übliche Weg für Speditionen.

Indirekte Vertretung
Der Vertreter handelt im eigenen Namen, aber für Rechnung des Kunden. Er wird selbst Anmelder und haftet bei der Einfuhr neben dem Kunden für die Abgaben. Sie kommt vor allem vor, wenn der Importeur nicht in der EU ansässig ist.

Zollvollmacht
Vor der ersten Zollanmeldung muss eine schriftliche Vollmacht des Kunden vorliegen. Wer nicht erklärt, als Vertreter zu handeln, oder keine Vollmacht hat, gilt als im eigenen Namen handelnd und haftet selbst.

Rechtsgrundlage
Zollkodex der Union (Verordnung (EU) Nr. 952/2013): Artikel 18 und 19 zur Vertretung, Artikel 77 zum Zollschuldner bei der Einfuhr.

Quelle zur EORI-Nummer: https://www.bmf.gv.at/themen/zoll/fuer-unternehmen/eori-registrierung.html`,
  },
  {
    slug: "checkliste",
    title: "Zoll-Grundwissen: Checkliste für die Disposition",
    content: `Bei der Auftragsannahme fragen
Liegt der Lade- oder Entladeort außerhalb der EU, oder führt die Strecke durch ein Drittland wie die Schweiz oder Serbien? Ist die Ware Unionsware oder unverzollt? Wer macht Ausfuhr- und Einfuhrverzollung, und wer zahlt? Welcher Incoterm gilt? Wo wird verzollt, und zu welchen Öffnungszeiten?

Welches Papier passt
Export in ein Drittland: Ausfuhranmeldung mit ABD. Unverzollte Ware in der EU: T1. Unionsware durch die Schweiz: T2. Transport unter Verschluss in Länder außerhalb des gemeinsamen Versandverfahrens: Carnet TIR prüfen. Messegut mit Rückkehr: Carnet ATA. Lieferung innerhalb der EU mit Unionsware: keine Zollanmeldung.

Incoterms kurz
EXW: Käufer organisiert alles, auch die Ausfuhr. Das macht in der Praxis oft Probleme beim Ausfuhrnachweis. FCA: Verkäufer macht die Ausfuhrverzollung. DAP: Verkäufer liefert, Käufer verzollt die Einfuhr. DDP: Verkäufer trägt auch Einfuhrabgaben.

Papiere für den Fahrer
CMR-Frachtbrief, Rechnung, Packliste, Zolldokument mit MRN (ABD, VBD oder Carnet), Ursprungsnachweis falls vorhanden, Kontakt des Zollagenten, bei Gefahrgut die ADR-Unterlagen.

Anweisung an den Fahrer
Dokumente vor der Abfahrt mit der Ladung vergleichen. Beim vorgesehenen Zollamt anhalten und abfertigen lassen. Plomben nicht öffnen. Bei T1 erst nach Freigabe abladen. Bei Abweichungen, Beschädigung oder Verzögerung sofort die Disposition anrufen.

Zeit einplanen
Öffnungszeiten der Zollstellen, Feiertage beider Länder, Wartezeit an der Grenze und mögliche Beschau.`,
  },
];

export const customsKnowledge = documents.map((document) => ({
  ...document,
  type: "ZOLL",
  content: `${document.content}\n\n${STAND}`,
}));
