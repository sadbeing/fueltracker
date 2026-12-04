// Curated list of what's actually sold/driven in Pakistan (PakWheels has no public API; scraping it breaks its terms).
// "*" after a model = diesel by default. Users can always type their own make/model.
const raw = {
  car: {
    Suzuki: "Alto,Cultus,Swift,Wagon R,Every,Bolan,Ravi,Jimny,Celerio,S-Presso",
    Toyota: "Corolla,Yaris,Hilux*,Fortuner*,Land Cruiser Prado,Aqua,Prius,Vitz,Passo,Hiace*",
    Honda: "Civic,City,BR-V,HR-V,Vezel,Fit",
    Kia: "Picanto,Stonic,Sportage,Sorento,Carnival",
    Hyundai: "Tucson,Elantra,Sonata",
    Changan: "Alsvin,Oshan X7,Karvaan",
    Haval: "Jolion,H6",
    MG: "HS,ZS",
    Chery: "Tiggo 4 Pro,Tiggo 8 Pro",
    DFSK: "Glory 580",
    Proton: "Saga,X70",
    Daihatsu: "Mira,Cuore,Move,Hijet",
    Nissan: "Dayz,Juke",
    BAIC: "BJ40 Plus",
  },
  bike: {
    Honda: "CD 70,CG 125,Pridor,CB 150F,CB 125F,CBR 150",
    Yamaha: "YBR 125,YBR 125G,YB125Z",
    Suzuki: "GS 150,GD 110S,GR 150",
    United: "US 70,US 100",
    "Road Prince": "RP 70,RP 110,RP 150",
    Unique: "UD 70",
    "Super Power": "SP 70",
    Metro: "MR 70",
  },
};

export const CATALOG = Object.fromEntries(
  Object.entries(raw).map(([kind, makes]) => [
    kind,
    Object.fromEntries(Object.entries(makes).map(([mk, ms]) => [mk, ms.split(",").map((m) => ({ name: m.replace("*", ""), diesel: m.endsWith("*") }))])),
  ])
);
