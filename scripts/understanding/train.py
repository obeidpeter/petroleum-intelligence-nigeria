"""Train the private worker's small masked language encoder. No question logs or answer data."""
import base64, hashlib, json, random, re
from pathlib import Path
import torch
from torch import nn

root = Path(__file__).resolve().parents[2]
corpus = Path(__file__).with_name('corpus.txt')
seed = 7421
rng = random.Random(seed)
torch.manual_seed(seed)
torch.set_num_threads(2)
torch.use_deterministic_algorithms(True)
width, heads, layers, limit = 48, 4, 2, 32
examples = []
for line in corpus.read_text().splitlines():
    if not line or line.startswith('#'):
        continue
    target, forms = line.split(': ', 1)
    examples.extend((target, x) for x in forms.split('|'))
labels = sorted(set(y for y, _ in examples))
prefixes = ['', '', 'please', 'can you tell me', 'please tell me', 'i need to know',
            'could you show me', 'for nigeria', 'from the public records', 'in simple terms',
            'in the reports', 'in the data', 'in the statistics', 'in your records']
suffixes = ['', '', 'please', 'in nigeria', 'in the report', 'for me',
            'according to the data', 'as reported', 'in the records', 'on the platform']
alternatives = {'recorded': ['reported', 'shown', 'published'], 'report': ['table','records'],
                'figure': ['level', 'number', 'value'], 'volume': ['amount', 'quantity'],
                'much': ['much'], 'country': ['nation'], 'from': ['between'],
                'tell': ['show', 'give'], 'change': ['movement', 'difference'],
                'average': ['mean'], 'mean': ['average'], 'calculate': ['compute', 'work out'],
                'company': ['firm','business'], 'operates': ['runs','manages'],
                'show': ['tell','give'], 'official': ['national'], 'definition': ['meaning'],
                'supplied': ['delivered'], 'required': ['needed'], 'a': ['one'],
                'charge': ['cost', 'fee'], 'where': ['where'], 'monthly': ['monthly'],
                'permits': ['approvals','licences'], 'did': ['does'], 'this': ['that'],
                'venture': ['venture'], 'a rented': ['a leased'], 'the': ['the', 'our', '']}
def vary(form):
    words = []
    for w in form.split():
        if w in alternatives and rng.random() < .25:
            w = rng.choice(alternatives[w])
        words.append(w)
    return ' '.join([rng.choice(prefixes), *words, rng.choice(suffixes)]).split()
rows = [(labels.index(y), vary(s)) for y, s in examples for _ in range(15)]
vocab = ['<pad>', '<cls>', '<unknown>', '<mask>'] + sorted({w for _, row in rows for w in row})
ids = {s: k for k, s in enumerate(vocab)}
def encode(words):
    assert len(words) < limit
    return [1] + [ids.get(w, 2) for w in words] + [0] * (limit - len(words) - 1)
X = torch.tensor([encode(row) for _, row in rows])
Y = torch.tensor([y for y, _ in rows])
class Block(nn.Module):
    def __init__(self):
        super().__init__()
        self.ln1, self.ln2 = nn.LayerNorm(width), nn.LayerNorm(width)
        self.qkv = nn.Linear(width, width * 3)
        self.out = nn.Linear(width, width)
        self.up = nn.Linear(width, width * 2)
        self.down = nn.Linear(width * 2, width)
        self.drop = nn.Dropout(.08)
    def forward(self, x, pad):
        b, n, _ = x.shape
        q,k,v = self.qkv(self.ln1(x)).view(b,n,3,heads,width//heads).permute(2,0,3,1,4)
        weights = ((q @ k.transpose(-1,-2)) / ((width//heads)**.5)).masked_fill(pad, -1e6).softmax(-1)
        x = x + self.drop(self.out((weights @ v).transpose(1,2).reshape(b,n,width)))
        return x + self.drop(self.down(self.up(self.ln2(x)).relu()))
class Encoder(nn.Module):
    def __init__(self):
        super().__init__()
        self.token = nn.Embedding(len(vocab),width)
        self.pos = nn.Embedding(limit,width)
        nn.init.normal_(self.pos.weight,std=.14)
        self.blocks = nn.ModuleList(Block() for _ in range(layers))
        self.norm = nn.LayerNorm(width)
        self.intent = nn.Linear(width,len(labels))
        self.language = nn.Linear(width,len(vocab))
    def forward(self, tokens):
        x = self.token(tokens) + self.pos(torch.arange(tokens.size(1)))
        for block in self.blocks:
            x = block(x, (tokens == 0)[:,None,None,:])
        return self.norm(x)
net = Encoder()
opt = torch.optim.AdamW(net.parameters(), lr=.0035)
loss = nn.CrossEntropyLoss()
for epoch in range(21):
    if epoch == 16: opt.param_groups[0]['lr'] = .001
    hits = 0
    for batch in torch.randperm(len(Y)).split(96):
        clean = X[batch]
        clean = clean[:, :int((clean!=0).sum(1).max())]
        mask = (torch.rand_like(clean,dtype=torch.float32) < .11) & (clean>3)
        noisy = clean.masked_fill((torch.rand_like(clean,dtype=torch.float32) < .045)&(clean>3),2)
        encoded = net(noisy.masked_fill(mask,3))
        choices = net.intent(encoded[:,0])
        objective = loss(choices,Y[batch]) + .38 * loss(net.language(encoded[mask]),clean[mask])
        opt.zero_grad()
        objective.backward()
        torch.nn.utils.clip_grad_norm_(net.parameters(),1.)
        opt.step()
        hits += (choices.argmax(1) == Y[batch]).sum().item()
    print(epoch+1, 'training batch matches', hits, '/',len(Y),flush=True)
# Symmetric int8 quantisation, per tensor. Preserve only the inference weights.
net.eval()
raw = bytearray()
scales = []
for name, tensor in net.state_dict().items():
    if name.startswith('language.'): continue
    scale = max(float(tensor.abs().max()) / 127., 1.e-10)
    raw.extend((tensor/scale).round().to(torch.int8).contiguous().numpy().tobytes())
    scales.append(round(scale,11))
    tensor.copy_((tensor/scale).round() * scale)
# Words seen with each operation are also a constraint on the neural prediction.
# Reject a rephrase if it would drop a qualifier outside this operation.
allowed = {label: sorted({word for y, row in rows if y == i for word in row})
           for i, label in enumerate(labels) if label != 'reject'}
export = dict(allowed=allowed,width=width,heads=heads,layers=layers,limit=limit,vocab=vocab,labels=labels,
              scales=scales,parameters=len(raw),trainingRows=len(rows),seed=seed,
              corpusSha256=hashlib.sha256(corpus.read_bytes()).hexdigest())
# Store each operation's words as pairs of vocabulary indices. The decoder
# restores the same ordered arrays for the inference guard, without changing
# a weight, the vocabulary, or the permitted word set.
def export_module(export, raw):
    alphabet = '0123456789abcdefghijklmnopqrstuvwxyz'
    vocab = export['vocab']
    if len(vocab) > len(alphabet)**2:
        raise ValueError('Wider vocabulary indices required')
    codes = {word: alphabet[i//36] + alphabet[i%36] for i, word in enumerate(vocab)}
    compact = {key: value for key, value in export.items() if key != 'allowed'}
    packed = {key: ''.join(codes[w] for w in words) for key, words in export['allowed'].items()}
    dump = lambda x: json.dumps(x, separators=(',',':'))
    return ('// Generated by scripts/understanding/train.py. Do not edit by hand.\n'
            + '// prettier-ignore\nconst settings = ' + dump(compact) + ' as const;\n'
            + '// prettier-ignore\nconst packed = ' + dump(packed) + ' as const;\n'
            + '// prettier-ignore\nconst allowed = Object.fromEntries(Object.entries(packed).map(([task,code])=>[task,code.match(/../g)!.map(i=>settings.vocab[parseInt(i,36)]!)])) as Record<keyof typeof packed,string[]>;\n'
            + '// prettier-ignore\nexport const config = {allowed,...settings} as const;\n'
            + "// prettier-ignore\nexport const encodedWeights = '"+base64.b64encode(raw).decode()+"';\n")

out = root/'src/worker/understanding/weights.ts'
out.write_text(export_module(export, raw))
print('inference parameters:',len(raw),'bytes on disk:',out.stat().st_size)
with torch.no_grad():
    for name,text in examples[::17]:
        z=net.intent(net(torch.tensor([encode(text.split())]))[:,0]).softmax(1)[0]
        print(text,labels[z.argmax()],round(float(z.max()),5))
