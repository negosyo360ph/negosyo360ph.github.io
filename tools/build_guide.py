"""Builds docs/guide/index.html: the Negosyo360 user guide (simple English, step by step, real screenshots)."""
import html, pathlib, re

OUT = pathlib.Path('/home/claude/negosyo360ph.github.io/docs/guide/index.html')
landing = pathlib.Path('/home/claude/negosyo360ph.github.io/docs/index.html').read_text()
base_css = landing[landing.index('<style>') + 7: landing.index('</style>')]

SB = ('<div class="sbar"><span>9:41</span><span class="ic"><svg viewBox="0 0 18 12"><rect x="0" y="8" width="3" height="4" rx="1"/><rect x="5" y="5.5" width="3" height="6.5" rx="1"/><rect x="10" y="3" width="3" height="9" rx="1"/><rect x="15" y="0" width="3" height="12" rx="1"/></svg>'
      '<svg viewBox="0 0 16 12"><path d="M8 2.2c2.4 0 4.6.9 6.3 2.5l1.2-1.3C13.4 1.4 10.8.4 8 .4S2.6 1.4.5 3.4l1.2 1.3C3.4 3.1 5.6 2.2 8 2.2Zm0 3.6c1.4 0 2.7.5 3.7 1.4l1.2-1.3C11.6 4.7 9.9 4 8 4s-3.6.7-4.9 1.9l1.2 1.3c1-.9 2.3-1.4 3.7-1.4Zm0 3.6c.5 0 1 .2 1.3.5L8 11.6 6.7 9.9c.3-.3.8-.5 1.3-.5Z"/></svg>'
      '<svg viewBox="0 0 27 13"><rect x=".5" y=".5" width="23" height="12" rx="3.5" fill="none" stroke="currentColor" opacity=".4"/><rect x="2" y="2" width="17" height="9" rx="2"/><path d="M25 4.5v4c.8-.3 1.4-1.1 1.4-2s-.6-1.7-1.4-2Z" opacity=".45"/></svg></span></div><i class="island"></i>')

def phone(img, alt):
    return (f'<div class="dev"><div class="device"><div class="screen">{SB}'
            f'<img src="img/{img}.jpg" alt="{html.escape(alt)}" width="600" height="1226" loading="lazy" decoding="async"></div></div></div>')

def md(t):
    """Tiny formatter: **bold** and keep everything else escaped."""
    t = html.escape(t)
    return re.sub(r'\*\*(.+?)\*\*', r'<b>\1</b>', t)

def step(img, title, steps, tip=None, alt=None):
    li = ''.join(f'<li>{md(s)}</li>' for s in steps)
    tip_html = f'<p class="tip"><span>Tip</span>{md(tip)}</p>' if tip else ''
    return (f'<article class="step"><div class="txt"><h3>{md(title)}</h3><ol>{li}</ol>{tip_html}</div>'
            f'<figure>{phone(img, alt or title)}</figure></article>')

def section(id_, num, title, intro, body):
    return (f'<section class="chap" id="{id_}"><div class="chap-head"><span class="num">{num}</span>'
            f'<div><h2>{md(title)}</h2><p>{md(intro)}</p></div></div>{body}</section>')

def plain(title, items, kind='ul'):
    li = ''.join(f'<li>{md(i)}</li>' for i in items)
    return f'<div class="box"><h3>{md(title)}</h3><{kind}>{li}</{kind}></div>'

S = []

S.append(section('start', '1', 'Before you start',
  'Negosyo360 is a free app that helps you run your store. It counts your sales, your stock, your utang and your expenses, so you always know your numbers.',
  plain('What you need', [
    'An **Android phone**, a **laptop**, or an **iPhone**.',
    'Internet **only the first time** you open or install it. After that, it works even with no internet.',
    'About **1 minute** to set up your store.',
  ]) +
  '<div class="box"><h3>Words you will see</h3><dl class="words">'
  + ''.join(f'<dt>{md(a)}</dt><dd>{md(b)}</dd>' for a, b in [
    ('Sale', 'When a customer buys something from you.'),
    ('Price', 'How much the customer pays for one item.'),
    ('Cost', 'How much **you** paid for that item.'),
    ('Profit', 'What you earn: price minus cost. If price is ₱10 and cost is ₱8, profit is ₱2.'),
    ('Stock', 'How many of an item you still have in your store.'),
    ('Utang', 'When a customer takes items now and pays later.'),
    ('Expense', 'Money you spend to run the store, like electricity or transport.'),
    ('Supplier', 'The store or person where **you** buy your items.'),
    ('PIN', 'Your secret number that opens the app.'),
    ('Backup', 'A copy of all your store data, saved as a file.'),
  ]) + '</dl></div>'))

S.append(section('install', '2', 'Get the app',
  'Pick the way that fits your device. It is free on all of them.',
  '<div class="cards3">'
  + plain('Android phone', [
      'Open **negosyo360.web.app** in Chrome.',
      'Tap **Download for Android**.',
      'Open the downloaded file **Negosyo360.apk**.',
      'If your phone asks, allow **Install unknown apps** for Chrome, then tap **Install**.',
      'Tap **Open**. You will find Negosyo360 on your home screen.'], 'ol')
  + plain('Laptop or computer', [
      'Open **negosyo360.web.app/app** in Chrome or Edge.',
      'Click the **install icon** at the right side of the address bar, then **Install**.',
      'Negosyo360 now opens like a normal program, even offline.'], 'ol')
  + plain('iPhone', [
      'Open **negosyo360.web.app/app** in **Safari**.',
      'Tap the **Share** button (the square with an arrow).',
      'Tap **Add to Home Screen**, then **Add**.'], 'ol')
  + '</div><p class="note">Only download Negosyo360 from <b>negosyo360.web.app</b>. Do not install copies shared on Facebook or Messenger.</p>'))

S.append(section('setup', '3', 'Set up your store',
  'You only do this once. It takes about one minute.',
  step('01-welcome', 'Open the app', [
      'Open Negosyo360.',
      'Read the welcome screen.',
      'Tap **Get started**.'], 'Moving from another phone? Tap **Restore from a backup file** instead. See part 12.')
  + step('03-type-picked', 'Choose your business type', [
      'Find your kind of business, like **Sari-sari Store** or **Laundry Shop**.',
      'Tap it. A check mark appears.',
      'Tap **Use this business type**.'], 'Not in the list? Tap **Other** and type your business.')
  + step('04-details', 'Type your store details', [
      'Type your **business name**.',
      'Type your **address** and **contact number** if you want. They show on receipts.',
      'Tap **Continue**.'])
  + step('05-pin', 'Make your PIN', [
      'Type **your name**.',
      'Make a **PIN** with 6 numbers. Example: 246810.',
      'Type the same PIN again.',
      'Tap **Continue**.'], 'Write your PIN somewhere safe. If you forget it, nobody can reset it for you.')
  + step('06-start', 'Choose how to start', [
      'Tap **Start fresh** to start with an empty store.',
      'Or tap **Explore with sample data** to practice with a pretend store first.'], 'You can delete the sample data later in Settings & Backup → Data tools.')))

S.append(section('home', '4', 'Open the app and read your Home screen',
  'The Home screen shows how your store is doing today.',
  step('10-lock', 'Unlock the app', [
      'Open Negosyo360.',
      'Tap your name if there is more than one account.',
      'Type your PIN. The app opens by itself.'], 'The app locks itself after 15 minutes of no use. Tap the **lock icon** at the top to lock it yourself.')
  + step('07-home', 'Read your numbers', [
      '**Sales today**: money from today\'s sales.',
      '**Sales this month**: all sales this month.',
      '**Est. profit this month**: what you earned after costs and expenses.',
      '**Cash on hand**: money that should be in your drawer.',
      '**Customer utang**: money customers still owe you.',
      '**Low-stock items**: items that are almost gone.'], 'Profit can be below zero early in the month, for example right after you pay salaries. It goes up as you sell.')
  + step('08-home2', 'See your sales trend', [
      'Scroll down.',
      'The bars show your sales for the last 14 days.',
      '**How customers paid** shows cash, GCash, Maya, bank and utang.',
      'Below that: your **best sellers** and **low-stock alerts**.'])
  + step('09-menu', 'Move around the app', [
      'Use the buttons at the bottom: **Home**, **Sell**, **Stock**, **Utang**.',
      'Tap **More** to see everything else: Expenses, Suppliers, Employees, Reports and Settings.'])))

S.append(section('products', '5', 'Add your products and services',
  'Before you can sell, add the items you sell.',
  step('11-stock', 'Open your stock list', [
      'Tap **Stock** at the bottom.',
      'You see all your items, their price and how many are left.',
      'Green means OK. Orange means low. Red means out of stock.',
      'Tap **Add product** to add a new item.'])
  + step('12-add-product', 'Add an item', [
      'Choose **Product** (things with stock, like soft drinks) or **Service** (no stock, like a haircut).',
      'Type the **name**, like "Nescafe Classic Stick".',
      'Type a **category**, like "Beverages".',
      'Type the **selling price** and your **cost**. The app shows your profit.',
      'Type how many you have now in **Current stock**.',
      'Type when to warn you in **Alert when stock is at**.',
      'Tap **Add product**.'], 'Has a barcode? Tap the scan button next to **Barcode** to scan it with your camera.')
  + step('13-stock-in', 'Add or remove stock', [
      'Tap an item in the list.',
      'Tap **Stock-in** when new items arrive.',
      'Type the quantity and a note, like "Delivery from Puregold".',
      'Tap **Save**.',
      'Use **Stock-out**, **Adjust count** or **Damaged** the same way.'], 'Every change is saved in **Stock history** at the bottom, so you can always check what happened.')))

S.append(section('sell', '6', 'Sell to a customer',
  'This is what you will use the most. Selling takes only a few taps.',
  step('14-pos', 'Add items to the cart', [
      'Tap **Sell** at the bottom.',
      'Tap an item to add it. Tap again to add one more.',
      'Or search by name, or scan the barcode.',
      'The green bar at the bottom shows the items and total.',
      'Tap **View cart**.'])
  + step('15-cart', 'Check the cart', [
      'Tap **+** or **−** to change how many.',
      'Tap **×** to remove an item.',
      'Need a discount? Type it in **Discount** (₱ or %).',
      'Tap **Charge**.'])
  + step('16-pay-cash', 'Get paid in cash', [
      'Tap **Cash**.',
      'Type how much the customer gave, or tap a quick button like **₱100**.',
      'The app shows the **change** to give back.',
      'Tap **Complete sale**.'])
  + step('18-pay-utang', 'Other ways to pay', [
      '**GCash / Maya / Bank**: tap it and type the reference number from the customer\'s phone.',
      '**Utang**: tap it, choose the customer, and pick the date they will pay.',
      'The app shows how much utang they will have after this sale.',
      'Tap **Complete sale**.'], 'For GCash and Maya, check that the money really arrived before you give the items.')
  + step('17-receipt', 'The receipt', [
      'After the sale, you see the receipt.',
      'Tap **Print** if you have a printer.',
      'Tap **New sale** to serve the next customer.'], 'Stock goes down by itself when you sell. You do not need to count it again.')
  + step('19-history', 'See past sales', [
      'In Sell, tap **Sales history**.',
      'Pick a date to see all sales that day.',
      'You see the total and how customers paid.',
      'Tap a sale to see its receipt again.'])
  + step('20-cancel', 'Cancel a wrong sale', [
      'Open the sale in **Sales history**.',
      'Tap **Cancel this sale**.',
      'Type the reason, like "Customer changed mind".',
      'Tap **Cancel sale**. The items go back to stock.'], 'Only owners and managers can cancel. The sale stays in the records, marked as cancelled, so nothing is hidden.')))

S.append(section('utang', '7', 'Keep track of utang',
  'No more lost notebook. The app remembers who owes you and how much.',
  step('21-utang', 'See who owes you', [
      'Tap **Utang** at the bottom.',
      'You see the total utang and how much is overdue.',
      'Each customer shows their balance.',
      '**Overdue** (red) means they missed the date to pay.'])
  + step('22-ledger', 'Open a customer', [
      'Tap a customer\'s name.',
      'You see their **balance** and full **history**: what they bought and what they paid.'])
  + step('23-pay-utang', 'Record a payment', [
      'Tap **Payment**.',
      'Type how much they paid, or tap **Full** for everything.',
      'Choose Cash, GCash, Maya or Bank.',
      'Tap **Save**. The balance goes down.'], 'Tap **Remind** to send a polite reminder through Messenger, Viber or text. It is free.')
  + step('24-add-customer', 'Add a new customer', [
      'In Utang, tap **Add customer**.',
      'Type the **name** and **mobile number**.',
      'Set an **utang limit** if you want. The app warns you when they go over it.',
      'Tap **Add customer**.'], 'Old utang from your notebook? Open the customer, tap **Utang**, type the amount and write "old balance".')))

S.append(section('expenses', '8', 'Record your expenses',
  'Expenses are money you spend for the store. Recording them shows your real profit.',
  step('25-expenses', 'See your expenses', [
      'Tap **More** → **Expenses**.',
      'You see the total for this month and today.',
      'Expenses are grouped by day and by category.'])
  + step('26-add-expense', 'Add an expense', [
      'Tap **Add expense**.',
      'Type the **amount**.',
      'Tap a **category**, like Electricity.',
      'Choose where the money came from: Cash, GCash, Maya or Bank.',
      'Add a note if you want, then tap **Add expense**.'])
  + step('27-drawer', 'Keep your cash drawer right', [
      'Each morning, tap **Opening** and type the cash you put in the drawer.',
      'Tap **Add** when you put in more cash, like coins for change.',
      'Tap **Take out** when you take money out, like for the bank.'], 'Then **Cash on hand** on your Home screen tells you how much should be in the drawer.')))

S.append(section('suppliers', '9', 'Buy from your suppliers',
  'Order new stock and keep track of what you owe your suppliers.',
  step('28-suppliers', 'Your suppliers', [
      'Tap **More** → **Suppliers**.',
      'Tap **+ Supplier** to add where you buy your items.',
      'You see how much you owe each supplier.'], 'Only owners and managers can open Suppliers.')
  + step('29-po', 'Make an order', [
      'Tap **New purchase**.',
      'Choose the **supplier**.',
      'Tap **Add all low-stock items**, or search items to add.',
      'Change the quantity and cost if needed.',
      'Tap **Save purchase order**.'], 'Tap **Send order** to send the list to your supplier on Messenger or Viber.')
  + step('30-receive', 'When the delivery arrives', [
      'Open the order and tap **Receive**.',
      'Change the numbers if the delivery was short.',
      'Tick **I paid on delivery** if you paid right away.',
      'Tap **Confirm received**. Your stock goes up by itself.'])))

S.append(section('staff', '10', 'Track your staff',
  'Record when your staff come in and go home.',
  step('31-attendance', 'Time in and time out', [
      'Tap **More** → **Employees**.',
      'Tap **Add employee** to add your staff and their daily rate.',
      'When they arrive, tap **Time in** next to their name.',
      'When they go home, tap **Time out**.'], 'Forgot to tap? Owners can tap the pencil to fix the time.')
  + step('32-staff-report', 'Monthly report', [
      'Tap the **Reports** tab in Employees.',
      'You see days worked, hours and estimated wages.',
      'Tap **Export CSV** to open it in Excel.'], 'Estimated wages are a guide only, not official payroll.')))

S.append(section('reports', '11', 'See your reports',
  'Reports show your numbers for any day, week or month.',
  step('33-reports', 'Open a report', [
      'Tap **More** → **Reports**.',
      'Choose a report: Sales, Profit, Expenses, Inventory, Stock movement, Customer balances or Attendance.',
      'Choose the dates: Today, Last 7 days, This month, or Custom.',
      'Tap **PDF**, **Excel** or **CSV** to save it, or **Print** to print it.'], 'Tap **All reports to Excel** to get every report in one file.')))

S.append(section('settings', '12', 'Settings, staff accounts and backup',
  'Protect your store and keep a copy of your data.',
  step('39-backup', 'Make a backup (do this every week)', [
      'Tap **More** → **Settings & Backup**.',
      'Tap **Download backup**.',
      'Send the file to yourself on Google Drive or Messenger.'], 'Your data is saved only on your phone. If the phone is lost and you have no backup, the data is gone.')
  + plain('Move to a new phone', [
      'On the old phone, tap **Download backup** and send the file to yourself.',
      'On the new phone, install Negosyo360 and tap **Restore from a backup file**.',
      'Choose the file. Use your same PIN to open it.'], 'ol')
  + step('34-accounts', 'Accounts and PINs', [
      'Find **Accounts & PINs**.',
      'Tap the **key icon** to change a PIN.',
      'Tap **Add** to make an account for your staff.'])
  + step('35-add-cashier', 'Add a cashier', [
      'Type their **name**.',
      'Choose **Cashier** (can only sell) or **Manager** (can see profit).',
      'Give them their own **PIN**.',
      'Tap **Add account**.'], 'Give each staff member their own PIN. The app records who made each sale and cancellation.')
  + step('36-modules', 'Show only what you need', [
      'Find **Modules**.',
      'Switch off parts you do not use, like Employees.',
      'They disappear from the menu. Your data is kept.'])
  + step('37-safety', 'Keep your store safe', [
      'Read **Keep your store safe**.',
      'Green checks mean you are doing well.',
      'Orange means something to fix, like a short PIN or an old backup.'])))

S.append(section('support', '13', 'Support Negosyo360 (optional)',
  'Negosyo360 is free forever. If it helps you, you can send a small thank-you.',
  step('38-support', 'Send a thank-you through GCash', [
      'Go to **Settings & Backup** → **Support Negosyo360**.',
      'Tap **₱20**, **₱50** or **₱100**.',
      'Scan the QR code with GCash, or tap **Save QR** and upload it in GCash.',
      'Check the name shows **JE***E C.**, then send.'], 'It is completely optional. Every feature stays free.')))

S.append(section('daily', '14', 'Your daily checklist',
  'Do these simple steps every day and your numbers will always be right.',
  '<div class="cards3">'
  + plain('Morning', ['Unlock the app.', 'Record your **opening cash**.', 'Staff tap **Time in**.'], 'ol')
  + plain('During the day', ['Sell everything through **Sell**.', 'Record **expenses** when you pay.', 'Record **utang payments** when customers pay.'], 'ol')
  + plain('Closing time', ['Check **Home** for sales and profit.', 'Look at **low-stock items**.', 'Staff tap **Time out**.', 'Once a week: **Download backup**.'], 'ol')
  + '</div>'))

faq = [
  ('Is it really free?', 'Yes. There is no subscription, no paid version and no ads.'),
  ('Do I need internet?', 'Only to install it and to get updates. After that, everything works without internet.'),
  ('Can someone else see my sales?', 'No. Your data stays on your phone. Negosyo360 has no server that collects it.'),
  ('Can I use it on my phone and laptop at the same time?', 'Each device keeps its own data. To copy your store to another device, download a backup and restore it there. They do not update each other by themselves.'),
  ('I forgot my PIN. What do I do?', 'If another owner or manager can open the app, they can set a new PIN for you in Accounts & PINs. If not, restore your latest backup on a fresh install and use the PIN you had then.'),
  ('My phone was lost. Is my data gone?', 'If you have a backup file, install Negosyo360 on a new phone and restore it. Without a backup, the data cannot be recovered.'),
  ('Why does profit show a minus sign?', 'It means your expenses this month are bigger than your profit from sales so far. This is common early in the month.'),
  ('How do I delete the sample data?', 'Go to Settings & Backup → Data tools → Clear all business data. Your PIN and store name stay.'),
]
S.append(section('faq', '15', 'Questions and answers', 'Quick answers to common questions.',
  '<div class="faq">' + ''.join(f'<details><summary>{md(q)}</summary><p>{md(a)}</p></details>' for q, a in faq) + '</div>'
  + '<div class="box help"><h3>Still need help?</h3><p>Message <b>Jessie Cajandab</b> on Facebook (<a href="https://www.facebook.com/jessiejessalou">JC JE Ssie</a>) or email <b>ajcajandab@gmail.com</b>. Free setup help is available.</p></div>'))

toc = [('start', 'Before you start'), ('install', 'Get the app'), ('setup', 'Set up your store'), ('home', 'Home screen'),
       ('products', 'Products'), ('sell', 'Sell'), ('utang', 'Utang'), ('expenses', 'Expenses'), ('suppliers', 'Suppliers'),
       ('staff', 'Staff'), ('reports', 'Reports'), ('settings', 'Settings & backup'), ('support', 'Support'),
       ('daily', 'Daily checklist'), ('faq', 'Questions')]

guide_css = '''
/* Guide: contents on the left, chapters with numbered steps and a real phone screen beside each step */
.dev{container-type:inline-size;width:100%}
.device{position:relative;padding:3.6cqw;border-radius:16.5cqw;background:linear-gradient(155deg,#4a505a 0%,#1d2126 35%,#0d0f12 100%);box-shadow:inset 0 0 0 .5cqw #6b727d,inset 0 0 0 1.4cqw #0b0d10,0 9cqw 16cqw -7cqw rgba(15,23,42,.45),0 4cqw 7cqw -4cqw rgba(15,23,42,.3)}
.device::before{content:"";position:absolute;left:-.9cqw;top:24%;width:1cqw;height:7%;border-radius:1cqw 0 0 1cqw;background:#2c3138;box-shadow:0 12cqw 0 #2c3138}
.device::after{content:"";position:absolute;right:-.9cqw;top:30%;width:1cqw;height:11%;border-radius:0 1cqw 1cqw 0;background:#2c3138}
.screen{position:relative;border-radius:13cqw;overflow:hidden;background:#fff}
.sbar{display:flex;align-items:center;justify-content:space-between;aspect-ratio:390/47;padding:0 7.5cqw 0 9cqw;background:#fff;color:#0f172a;font:600 4.1cqw/1 -apple-system,"Inter",sans-serif}
.sbar svg{height:3.4cqw;width:auto;display:block;fill:currentColor}.sbar .ic{display:flex;gap:1.4cqw;align-items:center}
.island{position:absolute;left:50%;top:2.6cqw;transform:translateX(-50%);width:30cqw;height:8.6cqw;border-radius:5cqw;background:#000}
.screen img{display:block;width:100%;height:auto}
.ghero{background:linear-gradient(180deg,#f0fdfa,#fff);border-bottom:1px solid var(--line);padding:clamp(28px,5vw,56px) 0}
.ghero h1{font-size:clamp(32px,5vw,48px);line-height:1.05}
.ghero p{font-size:18px;color:var(--ink-2);max-width:640px;margin:12px 0 0}
.layout{display:grid;grid-template-columns:230px minmax(0,1fr);gap:48px;padding-top:32px;padding-bottom:64px}
.toc{position:sticky;top:16px;align-self:start;font-size:15px}
.toc b{display:block;margin-bottom:8px;color:var(--ink-2);font-size:13px;text-transform:uppercase;letter-spacing:.04em}
.toc ol{list-style:none;margin:0;padding:0;counter-reset:t}
.toc li{counter-increment:t}
.toc a{display:flex;gap:10px;padding:6px 10px;border-radius:9px;color:var(--ink);text-decoration:none;font-weight:600}
.toc a::before{content:counter(t);color:var(--brand);min-width:18px}
.toc a:hover,.toc a.on{background:var(--accent-soft)}
.chap{padding:8px 0 40px;scroll-margin-top:16px}
.chap+.chap{border-top:1px solid var(--line);padding-top:40px}
.chap-head{display:flex;gap:16px;align-items:flex-start;margin-bottom:22px}
.chap-head .num{flex:none;width:48px;height:48px;border-radius:14px;background:var(--brand);color:#fff;display:grid;place-items:center;font-weight:800;font-size:22px}
.chap-head h2{font-size:clamp(24px,3vw,32px);line-height:1.15}
.chap-head p{margin:6px 0 0;color:var(--ink-2);font-size:17px;max-width:620px}
.step{display:grid;grid-template-columns:minmax(0,1fr) 210px;gap:40px;align-items:start;padding:22px 0;border-bottom:1px dashed var(--line)}
.step:last-child{border-bottom:0}
.step h3{font-size:21px;margin-bottom:10px}
.step ol,.box ol{margin:0;padding-left:22px;counter-reset:none}
.step li,.box li{margin:7px 0;font-size:17px;line-height:1.5;padding-left:4px}
.step li::marker,.box ol li::marker{color:var(--brand);font-weight:800}
.step figure{margin:0;max-width:210px;justify-self:center;width:100%}
.step .txt{padding-top:24px}
.tip{margin:14px 0 0;background:#fffbeb;border:1px solid #fde68a;border-radius:12px;padding:10px 14px;font-size:16px;color:#713f12}
.tip span{display:inline-block;background:#f59e0b;color:#1c1917;font-weight:800;font-size:12px;text-transform:uppercase;border-radius:6px;padding:2px 7px;margin-right:8px}
.box{background:var(--bg);border:1px solid var(--line);border-radius:16px;padding:18px 20px;margin:0 0 16px}
.box h3{font-size:19px;margin-bottom:8px}
.box ul{margin:0;padding-left:20px}
.cards3{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:16px}
.cards3 .box{margin:0}
.note{margin:16px 0 0;font-size:15px;color:var(--ink-2)}
.words{display:grid;grid-template-columns:max-content 1fr;gap:8px 16px;margin:0;font-size:17px}
.words dt{font-weight:800;color:var(--brand)}.words dd{margin:0}
.faq details{border:1px solid var(--line);border-radius:12px;padding:14px 16px;margin-bottom:10px;background:#fff}
.faq summary{font-weight:700;font-size:17px;cursor:pointer}
.faq p{margin:10px 0 0;font-size:17px;color:var(--ink-2)}
.help{margin-top:20px;background:var(--accent-soft);border-color:#99f6e4}
.toc-mobile{display:none}
@media (max-width:900px){
  .layout{grid-template-columns:minmax(0,1fr);gap:0}
  .toc{display:none}
  .toc-mobile{display:flex;flex-wrap:nowrap;gap:8px;overflow-x:auto;scrollbar-width:none;padding:12px clamp(16px,4vw,32px);border-bottom:1px solid var(--line);position:sticky;top:0;background:#fff;z-index:5}
  .toc-mobile a{flex:none;background:var(--bg);border:1px solid var(--line);border-radius:999px;padding:7px 13px;font-size:14px;font-weight:700;color:var(--ink);text-decoration:none}
  .step{grid-template-columns:minmax(0,1fr);gap:16px}
  .step .txt{padding-top:0}
  .step figure{max-width:220px}
  .cards3{grid-template-columns:minmax(0,1fr)}
  .chap{scroll-margin-top:64px}
}
@media print{.toc,.toc-mobile,header,footer{display:none}.layout{display:block}.step{break-inside:avoid}}
'''

head = landing[:landing.index('<style>')]
head = re.sub(r'<title>.*?</title>', '<title>Negosyo360 User Guide: how to use the free business app</title>', head, flags=re.S)
head = re.sub(r'<meta name="description" content="[^"]*">', '<meta name="description" content="Step-by-step guide to Negosyo360 with pictures: set up your store, sell, track stock and utang, record expenses, make reports and back up your data.">', head)
head = head.replace('content="https://negosyo360.web.app/">', 'content="https://negosyo360.web.app/guide/">').replace('href="https://negosyo360.web.app/">', 'href="https://negosyo360.web.app/guide/">')
head = head.replace('href="app/icons/icon-192.png"', 'href="../app/icons/icon-192.png"')

page = f'''{head}<style>{base_css}{guide_css}</style>
</head>
<body>
<header><div class="wrap">
  <a class="logo" href="../"><img src="../app/icons/icon-192.png" alt=""><span>Negosyo<b>360</b></span></a>
  <nav aria-label="Site"><a href="../">Home</a><a href="./">User guide</a><a href="../#install">Download</a></nav>
  <a class="btn btn-dark" style="padding:9px 14px;font-size:14px" href="../app/" data-goatcounter-click="open-web-app-guide">Open web app</a>
</div></header>
<div class="ghero"><div class="wrap">
  <h1>Negosyo360 User Guide</h1>
  <p>Learn how to use Negosyo360 step by step, with pictures. Start with part 1, or jump to what you need.</p>
</div></div>
<nav class="toc-mobile" aria-label="Guide sections">{''.join(f'<a href="#{i}">{html.escape(t)}</a>' for i, t in toc)}</nav>
<div class="wrap layout">
  <nav class="toc" aria-label="Guide contents"><b>Contents</b><ol>{''.join(f'<li><a href="#{i}">{html.escape(t)}</a></li>' for i, t in toc)}</ol></nav>
  <main>{''.join(S)}</main>
</div>
<footer><div class="wrap"><span>Negosyo360 by Jessie Cajandab</span><span>ajcajandab@gmail.com · <a href="https://www.facebook.com/jessiejessalou">Facebook: JC JE Ssie</a></span></div></footer>
<script src="guide.js" defer></script>
<script data-goatcounter="https://negosyo360.goatcounter.com/count" async src="https://gc.zgo.at/count.js"></script>
</body>
</html>
'''
OUT.write_text(page)
(OUT.parent / 'guide.js').write_text('''// Highlights the chapter you are reading in the contents list.
(() => {
  const links = [...document.querySelectorAll('.toc a')];
  const byId = new Map(links.map((a) => [a.getAttribute('href').slice(1), a]));
  const obs = new IntersectionObserver((entries) => {
    for (const e of entries) if (e.isIntersecting) {
      links.forEach((a) => a.classList.remove('on'));
      byId.get(e.target.id)?.classList.add('on');
    }
  }, { rootMargin: '-20% 0px -70% 0px' });
  document.querySelectorAll('.chap').forEach((s) => obs.observe(s));
})();
''')
print('written', len(page) // 1024, 'KB')
