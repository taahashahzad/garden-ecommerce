// Rasterize visible boxes, text, and loaded images in one bounded viewport.
// Avoid cloning the offscreen document or fetching its resources again.
export function paintViewport(root:HTMLElement,width:number,height:number) {
  const canvas=document.createElement('canvas')
  const scale=Math.min(.8,Math.sqrt(930000/(width*height)))
  canvas.width=Math.round(width*scale)
  canvas.height=Math.round(height*scale)
  const context=canvas.getContext('2d')
  if(!context)return null

  const onScreen=(box:DOMRect)=>box.width>0&&box.height>0&&box.bottom>0&&box.top<height&&box.right>0&&box.left<width
  context.scale(scale,scale)
  context.fillStyle=getComputedStyle(document.documentElement).backgroundColor
  context.fillRect(0,0,width,height)

  const range=document.createRange()
  let budget=500

  function paintText(node:Text,parent:CSSStyleDeclaration) {
    const value=node.textContent||''
    if(!value.trim())return
    context!.font=[parent.fontStyle,parent.fontWeight,parent.fontSize,parent.fontFamily].join(' ')
    context!.textBaseline='middle'
    context!.fillStyle=parent.color
    for(const word of value.matchAll(/\S+/g)) {
      if(--budget<=0)return
      range.setStart(node,word.index!)
      range.setEnd(node,word.index!+word[0].length)
      const box=range.getBoundingClientRect()
      if(onScreen(box)) context!.fillText(word[0],box.left,box.top+box.height*.5,box.width)
    }
  }
  function paintImage(node:HTMLImageElement,box:DOMRect,style:CSSStyleDeclaration) {
    if(!node.complete||!node.naturalWidth)return
    const {naturalWidth:w,naturalHeight:h}=node
    if(!['cover','contain'].includes(style.objectFit)){
      context!.drawImage(node,box.left,box.top,box.width,box.height)
      return
    }
    const fit=style.objectFit==='cover'?Math.max(box.width/w,box.height/h):Math.min(box.width/w,box.height/h)
    const [x,y]=style.objectPosition.split(' ').map(position=>Number.parseFloat(position)/100)
    const offsetX=(box.width-w*fit)*(Number.isFinite(x)?x:.5)
    const offsetY=(box.height-h*fit)*(Number.isFinite(y)?y:.5)
    context!.save()
    context!.beginPath()
    context!.rect(box.left,box.top,box.width,box.height)
    context!.clip()
    context!.drawImage(node,box.left+offsetX,box.top+offsetY,w*fit,h*fit)
    context!.restore()
  }
  function paint(node:HTMLElement) {
    if(--budget<=0||node.hidden||node.matches('[data-no-snapshot],script,style'))return
    const box=node.getBoundingClientRect()
    if(!onScreen(box))return
    const style=getComputedStyle(node)
    if(style.visibility==='hidden'||style.opacity==='0')return
    context!.save()
    try {
      const corner=Math.min(Number.parseFloat(style.borderTopLeftRadius)||0,box.width/2,box.height/2)
      if(corner||style.overflow==='hidden'){
        context!.beginPath()
        context!.roundRect(box.left,box.top,box.width,box.height,corner)
        context!.clip()
      }
      context!.fillStyle=style.backgroundColor
      context!.fillRect(box.left,box.top,box.width,box.height)
      if(node instanceof HTMLImageElement)paintImage(node,box,style)
      else if(node instanceof HTMLInputElement) {
        context!.font=style.font||'14px sans-serif'
        context!.textBaseline='middle'
        context!.fillStyle=style.color
        context!.fillText(node.value||node.placeholder,box.left+10,box.top+box.height/2,Math.max(0,box.width-20))
      } else {
        for(const child of node.childNodes) {
          if(child instanceof Text)paintText(child,style)
          if(child instanceof HTMLElement)paint(child)
        }
      }
    } finally {
      context!.restore()
    }
  }
  paint(root)
  return canvas
}
