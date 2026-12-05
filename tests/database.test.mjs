import { after,before,test } from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { PGlite } from '@electric-sql/pglite'

const sql=new PGlite()
const admin='11111111-1111-4111-8111-111111111111'
const buyer='22222222-2222-4222-8222-222222222222'
const other='33333333-3333-4333-8333-333333333333'
const request='44444444-4444-4444-8444-444444444444'
let product
let placed
const contact={full_name:'Garden Customer',phone:'03001234567',email:'customer@example.test',address:'12 Garden Street',city:'Lahore',postal_code:'54000',notes:''}
const items=(quantity)=>JSON.stringify([{product_id:product,quantity}])
async function as(role,uid,fn) {
  await sql.exec('set role '+role)
  await sql.query("select set_config('request.jwt.claim.sub',$1,false)",[uid||''])
  try {return await fn()} finally {await sql.exec("reset role; reset request.jwt.claim.sub")}
}
const place=(quantity,key,total,code=null)=>sql.query(
  'select public.place_order($1,$2,$3,$4,$5) receipt',[items(quantity),JSON.stringify(contact),key,total,code],
)
before(async()=>{
  // Minimal Supabase-owned objects. The application's schema and policies run unchanged.
  await sql.exec(String.raw`
    create role anon;
    create role authenticated;
    create schema auth;
    create schema storage;
    grant usage on schema auth,storage to anon,authenticated;
    create table auth.users(id uuid primary key,raw_user_meta_data jsonb);
    create function auth.uid() returns uuid language sql stable as $$
      select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid;
    $$;
    create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
    create table storage.objects(id uuid primary key default gen_random_uuid(),bucket_id text,name text);
    alter table storage.objects enable row level security;
    grant select,insert,update,delete on storage.objects to anon,authenticated;
  `)
  await sql.exec(await readFile(new URL('../supabase/schema.sql',import.meta.url),'utf8'))
  for(const id of [admin,buyer,other]) await sql.query("insert into auth.users values($1,'{\"role\":\"admin\"}')",[id])
  await sql.query("update public.profiles set role='admin' where id=$1",[admin])
  const result=await sql.query("update public.products set active=true,price=1000,sale_price=900,stock=3 returning id")
  product=result.rows[0].id
  await sql.exec("insert into public.coupons(code,kind,amount) values('GROW','percent',10)")
})
after(()=>sql.close())

test('anonymous catalog and scheduled publications respect RLS',async()=>{
  await sql.exec("insert into public.blog_posts(title,slug,author,status,published_at) values('Draft','draft','Editor','draft',null),('Future','future','Editor','published',now()+interval '1 day'),('Public','public','Editor','published',now())")
  await as('anon',null,async()=>{
    const visible=await sql.query('select slug from public.blog_posts')
    assert.deepEqual(visible.rows.map(row=>row.slug),['public'])
    assert.equal((await sql.query('select public.selling_price(p) value from public.products p')).rows[0].value,'900.00')
    await assert.rejects(sql.query('select * from public.customers'),/permission denied/)
    await assert.rejects(sql.query("insert into storage.objects(bucket_id,name) values('blog-images','anonymous.png')"),/row-level security/)
  })
})

test('privileged roles use the database profile and storage writes require admin',async()=>{
  await as('authenticated',buyer,async()=>{
    assert.equal((await sql.query('select role from public.profiles')).rows[0].role,'customer')
    await assert.rejects(sql.query("update public.profiles set role='admin'"),/permission denied/)
    assert.equal((await sql.query('update public.products set price=1')).affectedRows,0)
    await assert.rejects(sql.query('select public.admin_dashboard()'),/Administrator access/)
    await assert.rejects(sql.query("insert into storage.objects(bucket_id,name) values('blog-images','customer.png')"),/row-level security/)
    await assert.rejects(sql.query('select private.calculate_quote($1,null,false)',[items(1)]),/permission denied/)
  })
  await as('authenticated',admin,async()=>{
    await sql.query("insert into storage.objects(bucket_id,name) values('product-images','original.png')")
    assert.equal((await sql.query('select count(*)::integer n from storage.objects')).rows[0].n,1)
    assert.equal((await sql.query("select public.admin_dashboard()->>'products' n")).rows[0].n,'1')
  })
})

test('COD uses authoritative prices, is idempotent, and protects customer records',async()=>{
  await as('authenticated',buyer,async()=>{
    await assert.rejects(place(2,request,1,'GROW'),/total changed/)
    const quote=(await sql.query('select public.checkout_quote($1,$2) estimate',[items(2),'GROW'])).rows[0].estimate
    assert.equal(quote.total,1870)
    assert.equal(quote.lines[0].unit_price,900)
    const first=(await place(2,request,quote.total,'GROW')).rows[0].receipt
    assert.deepEqual((await place(2,request,0,'GROW')).rows[0].receipt,first)
    assert.deepEqual((await sql.query('select public.recover_order($1) receipt',[request])).rows[0].receipt,first)
    assert.match(first.number,/^FF-\d+$/)
    placed=(await sql.query('select id from public.orders')).rows[0].id
    await assert.rejects(place(2,other,1870,'GROW'),/Insufficient stock/)
    assert.equal((await sql.query('select stock from public.products')).rows[0].stock,1)
  })
  await as('authenticated',other,async()=>{
    assert.deepEqual((await sql.query('select id from public.orders')).rows,[])
    assert.deepEqual((await sql.query('select id from public.order_items')).rows,[])
    await assert.rejects(place(2,request,1870,'GROW'),/reference unavailable/)
    assert.equal((await sql.query('select public.recover_order($1) receipt',[request])).rows[0].receipt,null)
    await assert.rejects(sql.query('select public.admin_order_note($1)',[placed]),/Administrator access/)
  })
})

test('guest checkout works and cancellation restores stock once',async()=>{
  await as('anon',null,async()=>{
    const result=await place(1,'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',1150)
    assert.equal(result.rows[0].receipt.total,1150)
  })
  await as('authenticated',admin,async()=>{
    for(let i=0;i<2;i++)await sql.query("select public.admin_update_order($1,'cancelled','unpaid','Private note')",[placed])
    assert.equal((await sql.query('select stock from public.products')).rows[0].stock,2)
    await assert.rejects(sql.query("select public.admin_update_order($1,'confirmed','unpaid','')",[placed]),/cannot be reopened/)
    assert.equal((await sql.query('select public.admin_order_note($1) note',[placed])).rows[0].note,'Private note')
  })
})

test('authenticated cart updates are atomic and isolated by owner',async()=>{
  await as('authenticated',buyer,async()=>{
    await sql.query('select public.save_cart($1,$2)',[items(2),buyer])
    assert.equal((await sql.query('select quantity from public.cart_items')).rows[0].quantity,2)
    await assert.rejects(sql.query('select public.save_cart($1,$2)',[items(2),other]),/Cart owner required/)
    await assert.rejects(sql.query('select public.save_cart($1,$2)',[items(100),buyer]),/check constraint/)
    assert.equal((await sql.query('select quantity from public.cart_items')).rows[0].quantity,2)
  })
  await as('authenticated',other,async()=>assert.deepEqual((await sql.query('select id from public.cart_items')).rows,[]))
})

test('product editor preserves stock changed after the page was opened and CMS links content atomically',async()=>{
  await as('authenticated',admin,async()=>{
    const values=(await sql.query('select * from public.products where id=$1',[product])).rows[0]
    await assert.rejects(sql.query('select public.admin_save_product($1,$2,$3,$4)',[product,JSON.stringify({...values,stock:7}),'[]',3]),/Stock changed/)
    await sql.query('select public.admin_save_product($1,$2,$3,$4)',[product,JSON.stringify({...values,stock:3}),'[]',3])
    assert.equal((await sql.query('select stock from public.products')).rows[0].stock,2)
    const source=(await sql.query("select * from public.blog_posts where slug='draft'")).rows[0]
    const post=await sql.query('select public.admin_save_post($1,$2,$3) id',[source.id,JSON.stringify({...source,title:'Updated draft'}),[product]])
    assert.equal(post.rows[0].id,source.id)
    assert.equal((await sql.query('select product_id from public.blog_related_products')).rows[0].product_id,product)
  })
  await as('anon',null,async()=>assert.deepEqual((await sql.query('select id from public.blog_related_products')).rows,[]))
})

