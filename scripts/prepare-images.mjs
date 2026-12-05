import sharp from 'sharp'
import {mkdir} from 'node:fs/promises'

const [hero,tiles]=process.argv.slice(2)
if(!hero||!tiles)throw new Error('Provide the original hero and category image sheet paths.')
await mkdir('public/images',{recursive:true})
const {width,height}=await sharp(tiles).metadata()
const w=Math.floor(width/2),h=Math.floor(height/2)
await Promise.all([
  sharp(hero).resize(1536).webp({quality:83}).toFile('public/images/garden.webp'),
  sharp(hero).resize(768).webp({quality:75}).toFile('public/images/garden-small.webp'),
  ...['lawn','soil','seeds','tools'].map((name,i)=>sharp(tiles).extract({left:(i%2)*w+1,top:Math.floor(i/2)*h+1,width:w-2,height:h-2}).resize({width:640,withoutEnlargement:true}).webp({quality:79}).toFile('public/images/'+name+'.webp')),
])

