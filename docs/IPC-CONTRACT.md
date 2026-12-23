# Contrato IPC MoonClient (renderer ↔ main)

Renderer sin Node: solo `window.moon.invoke(channel, payload)` y `window.moon.on(event, cb)` vía preload. Todo handler devuelve `{ok:true,data}` o `{ok:false,error:"mensaje claro en español",code?}`. Progreso por eventos, nunca polling.

## Canales invoke
- `app:info` → {version, platform, dataDir, updateStatus}
- `settings:get` / `settings:set` {patch} → settings completos. Claves: language, theme, accent, lowEnd, animations, ramMb, jvmArgs, gameDir, javaPath, resolution{w,h,fullscreen}, autoUpdate, msClientId, curseforgeApiKey (set-only: get devuelve `curseforgeApiKeySet:boolean`, nunca la clave), perfMode(low|balanced|performance), closeOnLaunch
- `accounts:list` → [{id,name,uuid,active}] · `accounts:loginStart` → {userCode, verificationUri, expiresIn} (device code; el resultado llega por evento `auth:done`/`auth:error`) · `accounts:loginCancel` · `accounts:setActive` {id} · `accounts:remove` {id} · `accounts:refresh` {id}
- `versions:list` {type?} → [{id,type,releaseTime}] desde manifiesto oficial (caché) · `versions:loaders` {mcVersion} → {fabric:[],quilt:[],forge:[],neoforge:[]}
- `instances:list` → [{id,name,kind,mcVersion,loader,loaderVersion,ramMb,lastPlayed,icon}] · `instances:create` {name,kind,mcVersion,loader,loaderVersion} · `instances:update` {id,patch} · `instances:duplicate` {id} · `instances:delete` {id} · `instances:openFolder` {id}
- `game:play` {instanceId} → arranca descarga/lanzamiento; eventos `game:progress` {phase,label,done,total,percent}, `game:log` {line}, `game:started`, `game:exit` {code} · `game:stop` · `game:repair` {instanceId} (re-verifica hashes y re-descarga lo dañado) · `game:status`
- `java:list` → [{path,version,vendor}] detectados · `java:ensure` {mcVersion} → runtime oficial descargado si falta
- `library:search` {query,source:modrinth|curseforge|both,type:mod|modpack|shader|resourcepack|datapack,mcVersion,loader,offset} → {hits:[{source,id,slug,title,author,description,iconUrl,downloads,follows,versions,categories}],total}
- `library:project` {source,id} → ficha completa + versiones compatibles con la instancia activa
- `library:install` {source,projectId,versionId?,instanceId} → instala con dependencias; evento `library:progress`
- `mods:list` {instanceId} → [{file,name,version,source,projectId,enabled,size}] · `mods:toggle` {instanceId,file} · `mods:remove` {instanceId,file} · `mods:checkUpdates` {instanceId} → [{file,latestVersion}] · `mods:update` {instanceId,file}
- `modpacks:import` {filePath} (.mrpack o .zip CurseForge) · `modpacks:export` {instanceId,filePath,format:mrpack} · diálogo de archivos: `dialog:pickFile` {filters}, `dialog:pickFolder`, `dialog:saveFile` {defaultName}
- `modules:get` {instanceId} → config de módulos MoonClient (config/moonclient.json) · `modules:set` {instanceId,config}
- `news:list` → [{title,date,imageUrl,url}] oficiales con caché · `shell:openExternal` {url} (solo https)
- `backup:create` {instanceId} / `backup:list` {instanceId} / `backup:restore` {instanceId,file}

## Eventos main → renderer
`game:progress`, `game:log`, `game:started`, `game:exit`, `auth:done`, `auth:error`, `library:progress`, `update:status`

## Reglas
- Ningún botón sin handler real. Si falta Client ID/clave CurseForge, la UI lo explica y lleva a Ajustes, no simula éxito.
- Errores en español claro, con el detalle técnico en Logs.
- La UI nunca recibe tokens ni la clave de CurseForge.

## Moon Cosmetics + buscador de skins NameMC (todo gratis, cero pagos)
- `cosmetics:catalog` {category?,rarity?,query?} → items {id,name,category,rarity,description,icon(dataUri svg),colors,free:true,unlock}
- `cosmetics:inventory` → {unlocked:[],equipped:{slot:itemId},favorites:[],presets:[],history:[]}
- `cosmetics:equip` {itemId,options?} / `cosmetics:unequip` {slot} / `cosmetics:favorite` {itemId} / `cosmetics:presetSave` {name} / `cosmetics:presetApply` {id} / `cosmetics:presetDelete` {id}
- `cosmetics:badges` → catálogo + asignados (asignación especial solo servidor/admin, nunca falsificable desde cliente)
- `cosmetics:aiGenerate` {prompt,type,options} → cosmético generado guardado (textura PNG real + definición JSON) o error de moderación claro
- `cosmetics:aiEdit` {itemId,options} (color/intensidad/escala/rotación/posición/velocidad/transparencia)
- `cosmetics:export` {itemId,filePath} / `cosmetics:import` {filePath} (.mooncosmetic validado) / `cosmetics:gallery` (local + compartidos importados; galería pública requiere backend, se dice)
- Equipado se escribe en <instancia activa>/config/moonclient-cosmetics.json para el cliente en juego; solo lo ven otros usuarios MoonClient sincronizados, nunca se promete visibilidad universal.
