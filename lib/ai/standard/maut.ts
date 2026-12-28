import {
  COUNTRY_TARIFFS,
  TOLL_SECTIONS,
  TOLL_VEHICLE,
} from "@/lib/routing/tollTariffs";

/** Toll knowledge for the assistant, generated from the planner's database. */
const euro = (value: number, digits = 2) =>
  `${value.toFixed(digits).replace(".", ",")} €`;
const date = (iso: string) => iso.split("-").reverse().join(".");

const countries = COUNTRY_TARIFFS.map(
  ({ name, roads, rates }) =>
    `${name}\nMautpflichtig: ${roads}.\n${rates
      .map((rate) => `Ab ${date(rate.validFrom)}: ${euro(rate.perKm, 4)} pro km.`)
      .join("\n")}`,
).join("\n\n");

const sections = TOLL_SECTIONS.map(
  ({ name, between, km, rates }) =>
    `${name}\nAbschnitt ${between}, ${km} km.\n${rates
      .map(
        (rate) =>
          `Ab ${date(rate.validFrom)}: ${euro(rate.amount)}${
            rate.nightAmount === undefined
              ? ""
              : ` am Tag, ${euro(rate.nightAmount)} in der Nacht (22:00 bis 05:00 Uhr)`
          }.`,
      )
      .join("\n")}`,
).join("\n\n");

export const tollKnowledge = [
  {
    slug: "maut",
    title: "LKW-Maut: Tarife und Mautstellen in Österreich und Deutschland",
    type: "GENERAL",
    content: `Alle Beträge gelten für: ${TOLL_VEHICLE}. Sie sind ohne Umsatzsteuer. Andere Achszahlen und Emissionsklassen haben andere Tarife.

${countries}

Mautstellen und Abschnitte mit eigenem Tarif in Österreich
Diese Abschnitte werden statt des Kilometertarifs verrechnet.

${sections}

Quellen: https://www.go-maut.at/go-maut-bezahlen/tarife-go-maut/ und https://www.toll-collect.de/de/toll_collect/bezahlen/maut_tarife/p1745_mauttarife_07_2024.html

Stand: Dezember 2026. Richtwerte für die Planung. Verbindlich ist die Abrechnung der Mautbetreiber.`,
  },
];
