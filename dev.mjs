import http from 'node:http';
import {readFile} from 'node:fs/promises';
import {extname,resolve,sep} from 'node:path';
import {fileURLToPath} from 'node:url';
import handler from './api/analyze.js';

const root=fileURLToPath(new URL('./public',import.meta.url));
const types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.png':'image/png'};
const port=Number(process.env.PORT||4173);

http.createServer(async(req,res)=>{
  try{
    const pathname=new URL(req.url,'http://localhost').pathname;
    if(pathname==='/api/analyze'){
      res.status=code=>{res.statusCode=code;return res;};
      res.json=body=>{res.setHeader('Content-Type','application/json');res.end(JSON.stringify(body));return res;};
      if(req.method==='POST'){
        const chunks=[];
        let size=0;
        for await(const chunk of req){
          size+=chunk.length;
          if(size>720000)return res.status(413).json({error:'Preview is too large.'});
          chunks.push(chunk);
        }
        try{req.body=JSON.parse(Buffer.concat(chunks).toString());}
        catch{return res.status(400).json({error:'Invalid JSON.'});}
      }
      return await handler(req,res);
    }
    const target=resolve(root,'.'+decodeURIComponent(pathname==='/'?'/index.html':pathname));
    if(!target.startsWith(root+sep)||!types[extname(target)]){res.writeHead(404);return res.end();}
    const file=await readFile(target);
    res.writeHead(200,{'Content-Type':types[extname(target)]});res.end(file);
  }catch{res.writeHead(404);res.end();}
}).listen(port,'127.0.0.1',()=>console.log('Local studio at http://127.0.0.1:'+port));
