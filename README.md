# Mamavita 🌿

Jednostavna hrvatska aplikacija za praćenje **prehrane**, **tableta i suplemenata**, **njege kože**, **aktivnosti** i **težine**.

[![Preuzmi Mamavita APK](https://img.shields.io/badge/Preuzmi_Mamavita_APK-Android-3f8a2a?style=for-the-badge&logo=android&logoColor=white)](https://github.com/KTihana/Mamavita/releases/latest/download/Mamavita.apk)

> **Kako instalirati na Android mobitel:**
> 1. Dodirni zeleni gumb **Preuzmi Mamavita APK** iznad.
> 2. Otvori preuzetu datoteku `Mamavita.apk` i potvrdi instalaciju (*Dopusti iz ovog izvora* ako mobitel pita prvi put).
> 3. Za buduća ažuriranja otvori **Postavke → Provjeri ažuriranja** izravno unutar aplikacije!

---

## Što sve aplikacija ima
- **Prehrana:** kalorije, makronutrijenti, vitamini i minerali, unos vode, dnevni brazilski orah, hrvatska baza namirnica, barkod skener (Open Food Facts), AI slikanje obroka i deklaracija.
- **Moj dan:** dnevnik s glasovnim unosom na hrvatskom (`hr-HR`) i prepoznavanjem obroka iz teksta.
- **Tablete i suplementi:** dnevna check-lista, točan broj preostalih komada u kutiji, upozorenja kad tablete ponestaju, podsjetnici i automatsko zbrajanje vitamina u Prehranu.
- **Njega i fitness:** jutarnja/večernja skincare rutina, polica proizvoda, brojač koraka, vježbe, težina i dodatne tjelesne mjere.
- **Ažuriranja unutar aplikacije:** automatski provjerava najnovije GitHub izdanje i preuzima novi APK jednim dodirom.

## Lokalni razvoj
```bash
npm install
npm run dev
npm run build
```

## Objava nove verzije (automatski APK build)
1. Povećaj `"version"` u `package.json` (npr. `1.3.0` → `1.4.0`).
2. `git add . && git commit -m "v1.4.0" && git push`
3. GitHub Actions automatski izradi novi `Mamavita.apk` i objavi ga u **Releases** — gumb za preuzimanje i in-app ažuriranje odmah pokazuju novu verziju!
