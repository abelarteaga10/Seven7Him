import {readFileSync,writeFileSync} from 'node:fs'
import media from './src-tauri/motor/media.cjs'
const vocals=media.numberedFiles('src-tauri/audio')
const songs=Array.from({length:613},(_,i)=>{
 const n=String(i+1).padStart(3,'0')
 const song=JSON.parse(readFileSync('Datos/JSON/'+n+'.json','utf8').replace(/^\uFEFF/,''))
 if(song.numero!==i+1||!song.diapositivas.length||!vocals[song.numero])throw Error('Revisa el himno '+n)
 let end=0
 for(const s of song.diapositivas){
 if(!Number.isInteger(s.inicio_ms)||!Number.isInteger(s.fin_ms)||s.inicio_ms<end||s.fin_ms<=s.inicio_ms||s.fin_ms>song.duracion_ms)throw Error('Revisa los tiempos de '+n)
 end=s.fin_ms
 }
 return song
})
writeFileSync('src/catalog.json',JSON.stringify(songs))
console.log('Catálogo válido',songs.length,'himnos')
