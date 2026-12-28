import {
  auftragEntwurfSchema,
  entwurfToFormValues,
  formValuesToSendung,
  normalizeFirmenname,
  validateAuftrag,
  type AuftragEntwurf,
} from "../ai/auftragEntwurf";

const entwurf: AuftragEntwurf = {
  referenz: " TA-4711 ",
  kunde_name: "Huber GmbH",
  lade_adresse: "Industriestraße 1",
  lade_plz: "6020",
  lade_ort: "Innsbruck",
  lade_land: "at",
  entlade_adresse: null,
  entlade_plz: "80331",
  entlade_ort: "München",
  entlade_land: "DE",
  ladedatum: "2026-12-29",
  ladezeit: "7:30",
  entladedatum: "2026-12-30",
  entladezeit: null,
  gewicht: 4200,
  packungseinheit: "europalette",
  anzahl: 10,
  lademeter: null,
  verkaufspreis: null,
  hinweise: [],
  ersetzt_entwurf_id: null,
};

describe("auftragEntwurf", () => {
  it("turns a complete draft into a shipment", () => {
    expect(auftragEntwurfSchema.safeParse(entwurf).success).toBe(true);
    const values = entwurfToFormValues(entwurf);
    expect(validateAuftrag(values)).toEqual([]);
    expect(formValuesToSendung(values, "kunde-1")).toEqual({
      referenz: "TA-4711",
      kunde_id: "kunde-1",
      lade_plz: "6020",
      lade_ort: "Innsbruck",
      lade_adresse: "Industriestraße 1",
      lade_land: "AT",
      entlade_plz: "80331",
      entlade_ort: "München",
      entlade_adresse: null,
      entlade_land: "DE",
      ladedatum: "2026-12-29",
      ladezeit: "07:30",
      entladedatum: "2026-12-30",
      entladezeit: null,
      gewicht: 4200,
      packungseinheit: "europalette",
      anzahl: 10,
      lademeter: 4,
      verkaufspreis: null,
    });
  });

  it("leaves unusable values empty instead of guessing", () => {
    const values = entwurfToFormValues({
      ...entwurf,
      ladedatum: "2026-02-30",
      entladedatum: "nächste Woche",
      ladezeit: "25:00",
      gewicht: -5,
    });
    expect(values).toMatchObject({
      ladedatum: "",
      entladedatum: "",
      ladezeit: "",
      gewicht: "",
    });
    expect(validateAuftrag(values)).toEqual([
      "Ladedatum fehlt",
      "Entladedatum fehlt",
    ]);
  });

  it("prefers stated loading meters and rejects unloading before loading", () => {
    const values = entwurfToFormValues({
      ...entwurf,
      lademeter: 5.2,
      entladedatum: "2026-12-28",
    });
    expect(values.lademeter).toBe("5.2");
    expect(validateAuftrag(values)).toEqual([
      "Entladedatum liegt vor dem Ladedatum",
    ]);
  });

  it.each([
    ["Huber GmbH & Co. KG", "huber"],
    ["HUBER Ges.m.b.H.", "huber"],
    ["Müller-Transporte AG", "müller transporte"],
    ["Agrar Steiner e.U.", "agrar steiner"],
  ])("normalizes %s", (name, expected) => {
    expect(normalizeFirmenname(name)).toBe(expected);
  });
});
