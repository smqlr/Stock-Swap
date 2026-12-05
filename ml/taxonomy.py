# Fine classes the model predicts. Order = model output order.
CLASSES = [
    'tshirt', 'polo', 'longsleeve', 'top', 'hoodie', 'shirt', 'sweater', 'cardigan',
    'jacket', 'blazer', 'coat', 'jeans', 'trousers', 'shorts', 'skirt', 'dress', 'jumpsuit',
    'shoes', 'bag', 'backpack', 'hat', 'underwear', 'other',
]
IDX = {c: i for i, c in enumerate(CLASSES)}
