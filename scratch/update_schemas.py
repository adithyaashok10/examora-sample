with open('backend/app/schemas/schemas.py', 'r', encoding='utf-8') as f:
    c = f.read()

target1 = '''    images: Optional[List[Dict[str, Any]]] = []
    image_url: Optional[str] = None'''

replacement1 = '''    subquestions: Optional[List[Dict[str, Any]]] = []
    images: Optional[List[Dict[str, Any]]] = []
    image_url: Optional[str] = None'''

target2 = '''    page_previews: Optional[List[str]] = []'''

replacement2 = '''    page_previews: Optional[List[str]] = []
    examination_metadata: Optional[Dict[str, Any]] = None
    instructions: Optional[List[str]] = []'''

if target1 in c and 'subquestions:' not in c:
    c = c.replace(target1, replacement1, 1)

if target2 in c and 'examination_metadata:' not in c:
    c = c.replace(target2, replacement2, 1)

with open('backend/app/schemas/schemas.py', 'w', encoding='utf-8') as f:
    f.write(c)

print('Updated schemas.py successfully')

