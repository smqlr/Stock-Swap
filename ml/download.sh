#!/usr/bin/env bash
# Скачивает исходные данные для обучения в ./data (~10 ГБ). Запускать из папки ml/.
set -euo pipefail
D=${SS_DATA:-data}
mkdir -p "$D/cd_img" "$D/fp" "$D/oi/img"

# 1. Clothing dataset (Алексей Григорьев, CC0): ~5 тыс. фото вещей на ровной поверхности.
curl -s -o "$D/images.csv" https://raw.githubusercontent.com/alexeygrigorev/clothing-dataset/master/images.csv
python3 - "$D" <<'PY' > "$D/cd.cfg"
import csv, sys
for r in csv.DictReader(open(f'{sys.argv[1]}/images.csv')):
    if r['label'] in ('Not sure', 'Skip', 'Other', 'Body'): continue
    print(f'url = "https://raw.githubusercontent.com/alexeygrigorev/clothing-dataset/master/images/{r["image"]}.jpg"')
    print(f'output = "{sys.argv[1]}/cd_img/{r["image"]}.jpg"')
PY
curl -s --retry 3 --parallel --parallel-max 32 -K "$D/cd.cfg"

# 2. Fashionpedia (CC BY 4.0): 45 тыс. фото с разметкой одежды.
for f in annotations/instances_attributes_train2020.json annotations/instances_attributes_val2020.json images/train2020.zip images/val_test2020.zip; do
  curl -s --retry 3 -o "$D/fp/$(basename $f)" "https://s3.amazonaws.com/ifashionist-dataset/$f"
done
(cd "$D/fp" && unzip -q train2020.zip && unzip -q val_test2020.zip && rm train2020.zip val_test2020.zip)

# 3. Open Images (разметка CC BY 4.0, фото CC BY 2.0): сумки, рюкзаки, бельё и купальники, обувь, «не одежда».
curl -s -o "$D/oi-classes.csv" https://storage.googleapis.com/openimages/v7/oidv7-class-descriptions-boxable.csv
curl -s -o "$D/oi/validation-annotations-bbox.csv" https://storage.googleapis.com/openimages/v5/validation-annotations-bbox.csv
curl -s -o "$D/oi/test-annotations-bbox.csv" https://storage.googleapis.com/openimages/v5/test-annotations-bbox.csv
# из 2-гигабайтной разметки train берём только нужные классы: Backpack, Brassiere, Handbag, Jeans, Luggage and bags, Sock, Swimwear
printf '/m/01940j\n/m/01gmv2\n/m/080hkjn\n/m/0fly7\n/m/0hf58v5\n/m/01nq26\n/m/01gkx_\n' > "$D/oi/train_ids.txt"
head -1 "$D/oi/validation-annotations-bbox.csv" > "$D/oi/train-sel-bbox.csv"
curl -s https://storage.googleapis.com/openimages/v6/oidv6-train-annotations-bbox.csv | grep -F -f "$D/oi/train_ids.txt" >> "$D/oi/train-sel-bbox.csv"
python3 select_oi.py
curl -s --retry 3 --parallel --parallel-max 48 -K "$D/oi/dl.cfg"
