'use strict';
/**
 * Catálogo propio de Moon Cosmetics. Todo gratis (free:true): los especiales
 * se desbloquean por evento/logro/contribución, nunca pagando. Sin pagos,
 * suscripciones, monedas, lootboxes ni publicidad en todo MoonClient.
 *
 * Cada item lleva una definición utilizable por el cliente en juego
 * (partículas vanilla, textura procedural con semilla, modelo de cuboides,
 * keyframes de emote o badge), no solo un nombre. Iconos SVG generados por
 * código con formas propias; ningún asset de Lunar/Badlion/terceros.
 */

const RARITIES = {
  Common: '#b8c0cc',
  Uncommon: '#5fd68a',
  Rare: '#4db2ff',
  Epic: '#9d7bff',
  Legendary: '#ffb84d',
  Mythic: '#ff5d8f',
  Exclusive: '#ffe45e',
};

const FREE = { type: 'free', label: 'Gratis para todos' };
const EVENT = { type: 'event', label: 'Gratis en eventos de la comunidad' };
const ACHIEVEMENT = { type: 'achievement', label: 'Gratis al completar el logro indicado' };
const CONTRIBUTION = { type: 'contribution', label: 'Gratis por contribuir al proyecto (lo asigna el equipo)' };

function particles(particle, shape, count, radius, speed, extra = {}) {
  return { kind: 'particles', particle, shape, count, radius, speed, ...extra };
}
function capeDef(pattern, seed, animated = false) {
  return { kind: 'cape', texture: { width: 64, height: 32, pattern, seed }, animated, frames: animated ? 8 : 1, frameMs: animated ? 120 : 0 };
}
function modelDef(attach, cuboids, textureSeed) {
  return { kind: 'model', attach, texture: { width: 64, height: 64, seed: textureSeed }, cuboids };
}
function cuboid(from, to, uv = [0, 0]) { return { from, to, uv }; }
function emoteDef(durationMs, loop, keyframes) {
  return { kind: 'emote', durationMs, loop, keyframes };
}
function kf(t, pose) { return { t, pose }; }
function badgeDef(shape, glyph) { return { kind: 'badge', shape, glyph, texture: { width: 64, height: 64 } }; }

// [id, nombre, categoría, slot, rareza, descripción, colores, unlock, definición]
const RAW = [
  // ---- Auras ----
  ['aura-estrellas', 'Aura de Estrellas', 'aura', 'aura', 'Rare', 'Estrellas lentas orbitando al jugador.', ['#7cc4ff', '#ffffff'], FREE, particles('minecraft:end_rod', 'orbit', 24, 0.9, 0.02)],
  ['aura-energia-azul', 'Aura de Energía Azul', 'aura', 'aura', 'Epic', 'Anillo de energía azul pulsante.', ['#2e7bff', '#9fd8ff'], FREE, particles('minecraft:electric_spark', 'ring', 40, 1.0, 0.05, { pulse: true })],
  ['aura-fuego', 'Aura de Fuego Estilizado', 'aura', 'aura', 'Rare', 'Llamas estilizadas subiendo en espiral.', ['#ff7a2e', '#ffd23e'], FREE, particles('minecraft:flame', 'spiral', 36, 0.7, 0.04)],
  ['aura-electricidad', 'Aura Eléctrica', 'aura', 'aura', 'Epic', 'Chispas eléctricas alrededor del cuerpo.', ['#ffe45e', '#7cc4ff'], FREE, particles('minecraft:electric_spark', 'sphere', 30, 1.1, 0.09)],
  ['aura-cosmica', 'Aura Cósmica', 'aura', 'aura', 'Legendary', 'Polvo cósmico morado en órbita lenta.', ['#9d7bff', '#ff5dd2'], FREE, particles('minecraft:portal', 'orbit', 48, 1.2, 0.015)],
  ['aura-galaxia', 'Aura Galaxia', 'aura', 'aura', 'Mythic', 'Espiral galáctica con núcleo brillante.', ['#3b2e8f', '#7cc4ff', '#ffffff'], FREE, particles('minecraft:end_rod', 'galaxy-spiral', 64, 1.4, 0.02, { core: true })],
  ['aura-humo', 'Aura de Humo', 'aura', 'aura', 'Common', 'Humo suave a ras de suelo.', ['#8a93a3', '#4a505c'], FREE, particles('minecraft:smoke', 'disc', 20, 0.8, 0.01)],
  ['aura-neon', 'Aura Neón', 'aura', 'aura', 'Epic', 'Anillo neón morado muy visible de noche.', ['#c44dff', '#ff4dd8'], FREE, particles('minecraft:glow', 'ring', 44, 1.0, 0.03, { glow: true })],
  ['aura-luminosa', 'Aura Luminosa', 'aura', 'aura', 'Uncommon', 'Destellos de luz cálida.', ['#ffe9a3', '#ffffff'], FREE, particles('minecraft:glow', 'sphere', 18, 0.9, 0.01)],
  ['aura-particulas-luna', 'Aura Lunar', 'aura', 'aura', 'Legendary', 'Polvo lunar azul siguiendo un anillo inclinado.', ['#a8c8ff', '#e8f2ff'], FREE, particles('minecraft:snowflake', 'tilted-ring', 40, 1.1, 0.02)],

  // ---- Capas ----
  ['capa-luna', 'Capa Luna Creciente', 'capa', 'cape', 'Rare', 'Luna creciente bordada sobre azul noche.', ['#101a33', '#e8f2ff'], FREE, capeDef('moon', 'capa-luna')],
  ['capa-galaxia', 'Capa Galáctica Animada', 'capa', 'cape', 'Mythic', 'Estrellas animadas sobre una nebulosa.', ['#1b1040', '#9d7bff', '#ffffff'], FREE, capeDef('galaxy', 'capa-galaxia', true)],
  ['capa-amanecer', 'Capa Amanecer', 'capa', 'cape', 'Uncommon', 'Degradado cálido de amanecer sobrio.', ['#2e1a3a', '#ff9a5c'], FREE, capeDef('gradient', 'capa-amanecer')],
  ['capa-bosque', 'Capa Bosque', 'capa', 'cape', 'Common', 'Verde bosque con hojas pixeladas.', ['#14301c', '#5fd68a'], FREE, capeDef('leaves', 'capa-bosque')],
  ['capa-circuito', 'Capa Circuito', 'capa', 'cape', 'Epic', 'Pistas de circuito neón sobre negro.', ['#0a0f1a', '#2ee6a8'], FREE, capeDef('circuit', 'capa-circuito')],
  ['capa-fundador', 'Capa del Primer Eclipse', 'capa', 'cape', 'Exclusive', 'Capa exclusiva de los primeros eventos de MoonClient.', ['#0b0b14', '#ffe45e'], EVENT, capeDef('eclipse', 'capa-fundador', true)],

  // ---- Alas ----
  ['alas-dragon', 'Alas de Dragón', 'alas', 'wings', 'Legendary', 'Alas membranosas oscuras con borde morado.', ['#241533', '#9d7bff'], FREE, modelDef('back', [cuboid([-14, 0, 2], [-2, 12, 3]), cuboid([2, 0, 2], [14, 12, 3])], 'alas-dragon')],
  ['alas-angel', 'Alas de Luz', 'alas', 'wings', 'Epic', 'Alas blancas con plumas pixeladas.', ['#f4f7ff', '#bcd4ff'], FREE, modelDef('back', [cuboid([-13, 0, 2], [-2, 11, 3]), cuboid([2, 0, 2], [13, 11, 3])], 'alas-angel')],
  ['alas-mecanicas', 'Alas Mecánicas', 'alas', 'wings', 'Epic', 'Alas articuladas de metal azulado.', ['#33404f', '#7cc4ff'], FREE, modelDef('back', [cuboid([-15, 2, 2], [-2, 6, 4]), cuboid([2, 2, 2], [15, 6, 4])], 'alas-mecanicas')],
  ['alas-mariposa', 'Alas de Mariposa Nocturna', 'alas', 'wings', 'Rare', 'Alas moradas con lunares claros.', ['#4a2e7a', '#d8c8ff'], FREE, modelDef('back', [cuboid([-12, -2, 2], [-2, 10, 3]), cuboid([2, -2, 2], [12, 10, 3])], 'alas-mariposa')],

  // ---- Sombreros / máscaras / mochilas / accesorios / mascotas ----
  ['sombrero-mago-lunar', 'Sombrero de Mago Lunar', 'sombrero', 'hat', 'Rare', 'Sombrero puntiagudo con estrella.', ['#2a2e6e', '#ffe45e'], FREE, modelDef('head', [cuboid([-6, 8, -6], [6, 9, 6]), cuboid([-4, 9, -4], [4, 16, 4])], 'sombrero-mago')],
  ['sombrero-corona-hielo', 'Corona de Hielo', 'sombrero', 'hat', 'Legendary', 'Puntas de hielo translúcido.', ['#bfeaff', '#ffffff'], FREE, modelDef('head', [cuboid([-5, 8, -5], [5, 11, 5])], 'corona-hielo')],
  ['sombrero-gorra-moon', 'Gorra Moon', 'sombrero', 'hat', 'Common', 'Gorra oscura con luna bordada.', ['#14181f', '#7cc4ff'], FREE, modelDef('head', [cuboid([-5, 8, -5], [5, 11, 5]), cuboid([-5, 8, -9], [5, 9, -5])], 'gorra-moon')],
  ['sombrero-aureola', 'Aureola', 'sombrero', 'hat', 'Epic', 'Anillo dorado flotante sobre la cabeza.', ['#ffd23e', '#fff3b0'], FREE, modelDef('head', [cuboid([-5, 13, -5], [5, 14, 5])], 'aureola')],
  ['mascara-cyberpunk', 'Máscara Cyberpunk', 'mascara', 'mask', 'Epic', 'Visor neón sobre fondo negro.', ['#0a0a12', '#ff4dd8', '#2ee6ff'], FREE, modelDef('head', [cuboid([-5, 4, -6], [5, 8, -5])], 'mascara-cyber')],
  ['mascara-zorro', 'Máscara de Zorro', 'mascara', 'mask', 'Rare', 'Máscara blanca y naranja estilo festival.', ['#ffffff', '#ff7a2e'], FREE, modelDef('head', [cuboid([-5, 3, -6], [5, 8, -5])], 'mascara-zorro')],
  ['mascara-calavera-lunar', 'Máscara Calavera Lunar', 'mascara', 'mask', 'Legendary', 'Calavera estilizada con luna en la frente.', ['#e8e4da', '#101018'], FREE, modelDef('head', [cuboid([-5, 2, -6], [5, 8, -5])], 'mascara-calavera')],
  ['mochila-cohete', 'Mochila Cohete', 'mochila', 'backpack', 'Epic', 'Mochila con dos propulsores decorativos.', ['#c23b2e', '#e8e8e8'], FREE, modelDef('back', [cuboid([-5, 0, 3], [5, 10, 7]), cuboid([-7, 2, 3], [-5, 9, 6]), cuboid([5, 2, 3], [7, 9, 6])], 'mochila-cohete')],
  ['mochila-explorador', 'Mochila de Explorador', 'mochila', 'backpack', 'Common', 'Mochila verde con bolsillos.', ['#3a5a34', '#8a6a42'], FREE, modelDef('back', [cuboid([-5, 0, 3], [5, 10, 7])], 'mochila-explorador')],
  ['mochila-cristal', 'Mochila de Cristal Lunar', 'mochila', 'backpack', 'Mythic', 'Cristal morado flotante en una jaula ligera.', ['#9d7bff', '#e8dcff'], FREE, modelDef('back', [cuboid([-3, 2, 4], [3, 9, 7])], 'mochila-cristal')],
  ['accesorio-orbe', 'Orbe Flotante', 'accesorio', 'accessory', 'Rare', 'Esfera de energía orbitando el hombro.', ['#7cc4ff', '#ffffff'], FREE, { kind: 'model', attach: 'shoulder-orbit', texture: { width: 64, height: 64, seed: 'orbe' }, cuboids: [cuboid([-2, -2, -2], [2, 2, 2])], orbit: { radius: 14, speed: 0.6 } }],
  ['accesorio-luna-mini', 'Mini Luna Flotante', 'accesorio', 'accessory', 'Epic', 'Luna creciente miniatura flotante.', ['#e8f2ff', '#a8c8ff'], FREE, { kind: 'model', attach: 'shoulder-orbit', texture: { width: 64, height: 64, seed: 'mini-luna' }, cuboids: [cuboid([-3, -3, -1], [3, 3, 1])], orbit: { radius: 15, speed: 0.4 } }],
  ['accesorio-estrella', 'Estrella Compañera', 'accesorio', 'accessory', 'Uncommon', 'Estrella dorada que sigue al jugador.', ['#ffd23e', '#fff3b0'], FREE, { kind: 'model', attach: 'shoulder-orbit', texture: { width: 64, height: 64, seed: 'estrella' }, cuboids: [cuboid([-2, -2, -1], [2, 2, 1])], orbit: { radius: 13, speed: 0.8 } }],
  ['mascota-robot', 'Mascota Robot Flotante', 'mascota', 'pet', 'Epic', 'Robotito flotante con ojo luminoso.', ['#c8d2de', '#2ee6ff'], FREE, { kind: 'pet', model: modelDef('follow', [cuboid([-4, 0, -4], [4, 7, 4])], 'mascota-robot'), follow: { distance: 22, bobAmplitude: 2, bobSpeed: 1.4 } }],
  ['mascota-gato-lunar', 'Gato Lunar', 'mascota', 'pet', 'Rare', 'Gatito oscuro con luna en la frente.', ['#23232e', '#e8f2ff'], FREE, { kind: 'pet', model: modelDef('follow', [cuboid([-4, 0, -6], [4, 5, 6]), cuboid([-3, 5, -6], [3, 9, -2])], 'gato-lunar'), follow: { distance: 20, bobAmplitude: 1, bobSpeed: 2 } }],
  ['mascota-dragoncito', 'Dragoncito', 'mascota', 'pet', 'Legendary', 'Dragón pequeño que aletea a tu lado.', ['#3a2e6e', '#9d7bff'], FREE, { kind: 'pet', model: modelDef('follow', [cuboid([-3, 0, -7], [3, 5, 7])], 'dragoncito'), follow: { distance: 24, bobAmplitude: 3, bobSpeed: 2.6 } }],

  // ---- Efectos ----
  ['efecto-caminar-estrellas', 'Estelas de Estrellas al Caminar', 'efecto', 'effect_walk', 'Rare', 'Estrellas bajo los pies al moverte.', ['#7cc4ff', '#ffffff'], FREE, particles('minecraft:end_rod', 'trail', 6, 0.3, 0.01, { trigger: 'walk' })],
  ['efecto-saltar-nube', 'Nube al Saltar', 'efecto', 'effect_jump', 'Uncommon', 'Nubecita al despegar del suelo.', ['#ffffff', '#cfe4ff'], FREE, particles('minecraft:cloud', 'burst', 14, 0.5, 0.03, { trigger: 'jump' })],
  ['efecto-aterrizar-anillo', 'Anillo al Aterrizar', 'efecto', 'effect_land', 'Rare', 'Anillo de polvo lunar al caer.', ['#a8c8ff', '#ffffff'], FREE, particles('minecraft:poof', 'ring', 24, 1.2, 0.06, { trigger: 'land' })],
  ['efecto-victoria-confeti', 'Confeti de Victoria', 'efecto', 'effect_victory', 'Epic', 'Confeti de colores al ganar (donde el servidor lo permita).', ['#ff5d8f', '#ffd23e', '#5fd68a'], FREE, particles('minecraft:totem_of_undying', 'burst', 80, 1.6, 0.12, { trigger: 'victory' })],
  ['efecto-aparicion-portal', 'Aparición Portal Lunar', 'efecto', 'effect_spawn', 'Legendary', 'Espiral de portal al aparecer.', ['#9d7bff', '#7cc4ff'], FREE, particles('minecraft:portal', 'spiral', 60, 1.0, 0.08, { trigger: 'spawn' })],
  ['efecto-caminar-neon', 'Estela Neón al Caminar', 'efecto', 'effect_walk', 'Epic', 'Estela neón morada al moverte.', ['#c44dff', '#ff4dd8'], FREE, particles('minecraft:glow', 'trail', 8, 0.3, 0.01, { trigger: 'walk', glow: true })],

  // ---- Emotes (keyframes propios, grados por articulación) ----
  ['emote-saludo', 'Saludo', 'emote', 'emote', 'Common', 'Levanta la mano y saluda.', ['#7cc4ff'], FREE, emoteDef(1600, false, [kf(0, { rightArm: [0, 0, 0] }), kf(0.3, { rightArm: [-150, 0, -20] }), kf(0.5, { rightArm: [-150, 0, 20] }), kf(0.7, { rightArm: [-150, 0, -20] }), kf(1, { rightArm: [0, 0, 0] })])],
  ['emote-baile-lunar', 'Baile Lunar', 'emote', 'emote', 'Rare', 'Baile en bucle con balanceo y brazos arriba.', ['#9d7bff', '#7cc4ff'], FREE, emoteDef(2000, true, [kf(0, { body: [0, -18, 6], leftArm: [-140, 0, -30], rightArm: [-40, 0, 30] }), kf(0.25, { body: [0, 0, 0], leftArm: [-90, 0, -60], rightArm: [-90, 0, 60] }), kf(0.5, { body: [0, 18, -6], leftArm: [-40, 0, -30], rightArm: [-140, 0, 30] }), kf(0.75, { body: [0, 0, 0], leftArm: [-90, 0, -60], rightArm: [-90, 0, 60] }), kf(1, { body: [0, -18, 6], leftArm: [-140, 0, -30], rightArm: [-40, 0, 30] })])],
  ['emote-celebracion', 'Celebración', 'emote', 'emote', 'Uncommon', 'Saltitos con los brazos en alto.', ['#ffd23e', '#ff5d8f'], FREE, emoteDef(1800, true, [kf(0, { leftArm: [-170, 0, -15], rightArm: [-170, 0, 15], rootY: 0 }), kf(0.25, { leftArm: [-150, 0, -30], rightArm: [-150, 0, 30], rootY: 6 }), kf(0.5, { leftArm: [-170, 0, -15], rightArm: [-170, 0, 15], rootY: 0 }), kf(0.75, { leftArm: [-150, 0, -30], rightArm: [-150, 0, 30], rootY: 6 }), kf(1, { leftArm: [-170, 0, -15], rightArm: [-170, 0, 15], rootY: 0 })])],
  ['emote-victoria', 'Pose de Victoria', 'emote', 'emote', 'Epic', 'Puño al cielo, pose de campeón.', ['#ffb84d', '#ffffff'], FREE, emoteDef(2400, false, [kf(0, {}), kf(0.25, { rightArm: [-180, 0, 0], head: [-18, 0, 0], leftArm: [20, 0, -25] }), kf(0.8, { rightArm: [-180, 0, 0], head: [-18, 0, 0], leftArm: [20, 0, -25] }), kf(1, {})])],
  ['emote-reverencia', 'Reverencia', 'emote', 'emote', 'Common', 'Reverencia elegante de presentación.', ['#b8c0cc'], FREE, emoteDef(2000, false, [kf(0, {}), kf(0.4, { body: [42, 0, 0], leftArm: [10, 0, -55], rightArm: [-60, 0, 15] }), kf(0.65, { body: [42, 0, 0], leftArm: [10, 0, -55], rightArm: [-60, 0, 15] }), kf(1, {})])],
  ['emote-giro', 'Giro Completo', 'emote', 'emote', 'Rare', 'Giro de 360 grados con brazos abiertos.', ['#2ee6ff'], FREE, emoteDef(1200, false, [kf(0, { body: [0, 0, 0], leftArm: [0, 0, -80], rightArm: [0, 0, 80] }), kf(0.5, { body: [0, 180, 0], leftArm: [0, 0, -80], rightArm: [0, 0, 80] }), kf(1, { body: [0, 360, 0], leftArm: [0, 0, -80], rightArm: [0, 0, 80] })])],
  ['emote-pensativo', 'Pensativo', 'emote', 'emote', 'Common', 'Mano en la barbilla, mirando al suelo.', ['#8a93a3'], FREE, emoteDef(2600, false, [kf(0, {}), kf(0.3, { head: [24, 12, 0], rightArm: [-72, -18, 12], leftArm: [-18, 24, -40] }), kf(0.8, { head: [24, -8, 0], rightArm: [-72, -18, 12], leftArm: [-18, 24, -40] }), kf(1, {})])],
  ['emote-ola', 'La Ola', 'emote', 'emote', 'Uncommon', 'Ola con ambos brazos, ideal en grupo.', ['#5fd68a', '#7cc4ff'], FREE, emoteDef(1600, true, [kf(0, { leftArm: [-170, 0, -10], rightArm: [-60, 0, 40], body: [0, 0, -8] }), kf(0.5, { leftArm: [-60, 0, -40], rightArm: [-170, 0, 10], body: [0, 0, 8] }), kf(1, { leftArm: [-170, 0, -10], rightArm: [-60, 0, 40], body: [0, 0, -8] })])],

  // ---- Badges ----
  ['badge-community', 'Community Member', 'badge', 'badge', 'Common', 'Miembro de la comunidad MoonClient.', ['#7cc4ff', '#101a33'], FREE, badgeDef('circle', 'M')],
  ['badge-explorer', 'Moon Explorer', 'badge', 'badge', 'Uncommon', 'Explorador de la luna: gratis al usar MoonClient.', ['#a8c8ff', '#1b1040'], FREE, badgeDef('moon', '☾')],
  ['badge-early', 'Early Supporter', 'badge', 'badge', 'Rare', 'Apoyó MoonClient en sus primeros eventos.', ['#5fd68a', '#0e2a1a'], EVENT, badgeDef('star', '★')],
  ['badge-beta', 'Beta Tester', 'badge', 'badge', 'Epic', 'Probó versiones beta y reportó errores.', ['#9d7bff', '#1b1040'], CONTRIBUTION, badgeDef('hexagon', 'β')],
  ['badge-event-winner', 'Event Winner', 'badge', 'badge', 'Legendary', 'Ganó un evento de la comunidad.', ['#ffb84d', '#3a2408'], EVENT, badgeDef('trophy', '♛')],
  ['badge-champion', 'Champion', 'badge', 'badge', 'Legendary', 'Campeón de torneo comunitario.', ['#ff5d8f', '#3a0e20'], EVENT, badgeDef('shield', '♜')],
  ['badge-legend', 'Legend', 'badge', 'badge', 'Mythic', 'Leyenda de la comunidad por logros continuados.', ['#ff5dd2', '#2a0e33'], ACHIEVEMENT, badgeDef('diamond', '◆')],
  ['badge-contributor', 'Special Contributor', 'badge', 'badge', 'Epic', 'Contribución especial al proyecto.', ['#2ee6a8', '#0a2a20'], CONTRIBUTION, badgeDef('hexagon', '✦')],
  ['badge-developer', 'Developer', 'badge', 'badge', 'Exclusive', 'Equipo de desarrollo de MoonClient.', ['#2ee6ff', '#0a1a2a'], CONTRIBUTION, badgeDef('square', '</>')],
  ['badge-founder', 'Founder', 'badge', 'badge', 'Exclusive', 'Fundador de MoonClient.', ['#ffe45e', '#2a2408'], CONTRIBUTION, badgeDef('moon', '☾')],
];

const SHAPES = {
  aura: '<circle cx="32" cy="32" r="13" fill="none" stroke="{c1}" stroke-width="4" stroke-dasharray="6 7"/><circle cx="32" cy="32" r="5" fill="{c0}"/>',
  capa: '<path d="M22 8h20l4 44c-9 5-19 5-28 0z" fill="{c0}"/><path d="M38 20a9 9 0 1 0 4 12 11 11 0 0 1-4-12z" fill="{c1}"/>',
  alas: '<path d="M30 14C18 10 10 16 7 28c8-1 13 2 16 8-6 0-10 3-12 8 8 2 15-2 19-10z" fill="{c0}"/><path d="M34 14c12-4 20 2 23 14-8-1-13 2-16 8 6 0 10 3 12 8-8 2-15-2-19-10z" fill="{c1}"/>',
  sombrero: '<path d="M32 6l12 30H20z" fill="{c0}"/><rect x="12" y="38" width="40" height="7" rx="3" fill="{c0}"/><circle cx="32" cy="26" r="4" fill="{c1}"/>',
  mascara: '<path d="M12 20c13-6 27-6 40 0-1 16-9 26-20 26S13 36 12 20z" fill="{c0}"/><circle cx="24" cy="30" r="4" fill="{c1}"/><circle cx="40" cy="30" r="4" fill="{c1}"/>',
  mochila: '<rect x="19" y="14" width="26" height="36" rx="7" fill="{c0}"/><rect x="26" y="26" width="12" height="13" rx="3" fill="{c1}"/><path d="M26 14c0-6 12-6 12 0" fill="none" stroke="{c1}" stroke-width="4"/>',
  accesorio: '<circle cx="32" cy="32" r="11" fill="{c0}"/><ellipse cx="32" cy="32" rx="24" ry="8" fill="none" stroke="{c1}" stroke-width="3" transform="rotate(-18 32 32)"/>',
  mascota: '<rect x="18" y="22" width="28" height="24" rx="7" fill="{c0}"/><circle cx="26" cy="33" r="3.5" fill="{c1}"/><circle cx="38" cy="33" r="3.5" fill="{c1}"/><path d="M32 22V12" stroke="{c1}" stroke-width="4"/><circle cx="32" cy="10" r="4" fill="{c1}"/>',
  efecto: '<path d="M14 46c10-16 24-24 36-26" fill="none" stroke="{c0}" stroke-width="5" stroke-linecap="round" stroke-dasharray="2 9"/><path d="M46 10l2.5 6L55 18l-6.5 2L46 26l-2.5-6L37 18l6.5-2z" fill="{c1}"/>',
  emote: '<circle cx="32" cy="14" r="7" fill="{c0}"/><path d="M32 22v18M32 27L18 16M32 27l14-11M32 40l-10 15M32 40l10 15" stroke="{c0}" stroke-width="6" stroke-linecap="round" fill="none"/>',
  muerte: '<circle cx="32" cy="26" r="14" fill="{c0}"/><circle cx="26" cy="24" r="4" fill="{c1}"/><circle cx="38" cy="24" r="4" fill="{c1}"/><path d="M22 44h20M26 52h12" stroke="{c0}" stroke-width="5" stroke-linecap="round"/>',
  kill: '<path d="M36 6L16 38h14l-6 20 24-34H33z" fill="{c0}"/><circle cx="32" cy="32" r="26" fill="none" stroke="{c1}" stroke-width="3" stroke-dasharray="5 7"/>',
  meme: '<rect x="10" y="14" width="44" height="30" rx="9" fill="{c0}"/><path d="M24 44l-4 12 16-12" fill="{c0}"/><circle cx="23" cy="29" r="3.5" fill="{c1}"/><circle cx="41" cy="29" r="3.5" fill="{c1}"/><path d="M24 37c5 3 11 3 16 0" stroke="{c1}" stroke-width="3" fill="none" stroke-linecap="round"/>',
  badge: '<circle cx="32" cy="32" r="22" fill="{c1}"/><circle cx="32" cy="32" r="22" fill="none" stroke="{c0}" stroke-width="4"/><path d="M39 22a12 12 0 1 0 5 16 15 15 0 0 1-5-16z" fill="{c0}"/>',
};

function iconDataUri(item) {
  const [c0, c1 = '#ffffff'] = item.colors;
  const shape = (SHAPES[item.category] || SHAPES.accesorio)
    .replaceAll('{c0}', c0).replaceAll('{c1}', c1);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="#0d1119"/>${shape}</svg>`;
  return `data:image/svg+xml;base64,${Buffer.from(svg, 'utf8').toString('base64')}`;
}

const CURATED = RAW.map(([id, name, category, slot, rarity, description, colors, unlock, definition]) => {
  const item = {
    id, name, category, slot, rarity, rarityColor: RARITIES[rarity],
    description, colors, free: true, unlock, definition, source: 'catalog',
  };
  item.icon = iconDataUri(item);
  return item;
});
const curatedById = new Map(CURATED.map((i) => [i.id, i]));
const curatedByCategory = {};
for (const item of CURATED) (curatedByCategory[item.category] ||= []).push(item);

/* ------------------------------------------------------------------ *
 * Catálogo virtual: 2.500 por tipo × 14 tipos = 35.000 cosméticos.
 * No se guardan 35.000 archivos: cada item se genera de forma
 * determinista desde (categoría, índice) con combinaciones de forma,
 * paleta, patrón, material, rareza y nombre. La textura se pinta bajo
 * demanda al equipar/exportar (texture.cjs). Todo gratis.
 * ------------------------------------------------------------------ */
const PER_TYPE = 2500;
const CATEGORIES = {
  aura:      { label: 'Auras', slot: 'aura' },
  capa:      { label: 'Capas', slot: 'cape' },
  alas:      { label: 'Alas', slot: 'wings' },
  sombrero:  { label: 'Sombreros', slot: 'hat' },
  mascara:   { label: 'Máscaras', slot: 'mask' },
  mochila:   { label: 'Mochilas', slot: 'backpack' },
  accesorio: { label: 'Accesorios flotantes', slot: 'accessory' },
  mascota:   { label: 'Mascotas', slot: 'pet' },
  efecto:    { label: 'Efectos', slot: 'effect_walk' },
  emote:     { label: 'Emotes', slot: 'emote' },
  badge:     { label: 'Badges', slot: 'badge' },
  muerte:    { label: 'Animaciones de muerte', slot: 'death_animation' },
  kill:      { label: 'Efectos de kill', slot: 'kill_effect' },
  meme:      { label: 'Memes', slot: 'meme' },
};
const CATEGORY_KEYS = Object.keys(CATEGORIES);

const PALETTES = [
  ['#101a33', '#7cc4ff', '#ffffff'], ['#1b1040', '#9d7bff', '#ff5dd2'], ['#2a0e08', '#ff7a2e', '#ffd23e'],
  ['#0e2a3a', '#2ee6ff', '#ffffff'], ['#14301c', '#3ecf6e', '#d8ffb0'], ['#0a0a12', '#ff4dd8', '#2ee6ff'],
  ['#2a1e08', '#ffd23e', '#fff3b0'], ['#241533', '#c44dff', '#ffe45e'], ['#0a1a2a', '#2e7bff', '#9fd8ff'],
  ['#2a0e20', '#ff5d8f', '#ffd23e'], ['#10262b', '#2ee6c8', '#ffffff'], ['#1c1c26', '#b8c0cc', '#7cc4ff'],
  ['#33150f', '#e63b2e', '#ffb84d'], ['#0d2a14', '#5fd68a', '#ffe45e'], ['#20103a', '#8a5cff', '#2ee6ff'],
  ['#2e1a3a', '#ff9a5c', '#fff3b0'], ['#081c2c', '#4db2ff', '#cfeaff'], ['#26121f', '#ff8fb3', '#ffffff'],
  ['#14261c', '#a8e063', '#2ee6c8'], ['#1a1430', '#b7a6ff', '#ff5dd2'], ['#2c1a08', '#ffb84d', '#ff7a2e'],
  ['#0a2436', '#7ce7ff', '#9d7bff'], ['#24102e', '#e04dff', '#7cc4ff'], ['#101c14', '#8affc1', '#ffd23e'],
];
const PATTERNS = ['galaxy', 'stars', 'flames', 'ice', 'lightning', 'circuit', 'smoke', 'scales', 'leaves', 'rings'];
const MATERIALS = ['mate', 'brillante', 'cristal', 'metal lunar', 'terciopelo', 'neón suave', 'holográfico', 'obsidiana pulida'];
const PARTICLES = ['minecraft:end_rod', 'minecraft:portal', 'minecraft:flame', 'minecraft:snowflake',
  'minecraft:electric_spark', 'minecraft:glow', 'minecraft:smoke', 'minecraft:totem_of_undying',
  'minecraft:cloud', 'minecraft:poof', 'minecraft:happy_villager', 'minecraft:dragon_breath'];
const SOUNDS = ['minecraft:entity.player.levelup', 'minecraft:block.note_block.chime', 'minecraft:entity.firework_rocket.launch',
  'minecraft:block.amethyst_block.chime', 'minecraft:entity.experience_orb.pickup', 'minecraft:block.bell.use',
  'minecraft:entity.villager.yes', 'minecraft:item.totem.use'];

const ADJ = ['Lunar', 'Cósmico', 'Nocturno', 'Estelar', 'Galáctico', 'Neón', 'Cristalino', 'Sombrío',
  'Radiante', 'Místico', 'Eléctrico', 'Helado', 'Ígneo', 'Dorado', 'Plateado', 'Violeta', 'Celeste',
  'Abisal', 'Solar', 'Eclipsado', 'Flotante', 'Turbo', 'Mini', 'Mega', 'Épico', 'Legendario',
  'Silencioso', 'Brillante', 'Pixelado', 'Retro', 'Futurista', 'Ancestral', 'Salvaje', 'Tranquilo',
  'Infinito', 'Secreto', 'Perdido', 'Eterno', 'Supremo', 'Absurdo', 'Dramático', 'Sospechoso'];
const NOUNS = {
  aura: ['Anillo', 'Halo', 'Espiral', 'Órbita', 'Resplandor', 'Círculo', 'Vórtice', 'Manto', 'Corona', 'Estela'],
  capa: ['Manto', 'Capa', 'Velo', 'Estandarte', 'Túnica', 'Ala de tela', 'Bandera', 'Sábana heroica'],
  alas: ['Alas', 'Plumas', 'Aletas', 'Propulsores', 'Velas', 'Membranas'],
  sombrero: ['Sombrero', 'Corona', 'Gorra', 'Casco', 'Diadema', 'Chistera', 'Aureola', 'Capucha'],
  mascara: ['Máscara', 'Visor', 'Antifaz', 'Careta', 'Rostro', 'Yelmo'],
  mochila: ['Mochila', 'Zurrón', 'Cofre portátil', 'Propulsor', 'Maleta', 'Kit de aventura'],
  accesorio: ['Orbe', 'Estrella', 'Mini luna', 'Cristal', 'Cometa', 'Satélite', 'Gema', 'Farolillo'],
  mascota: ['Gatito', 'Robotito', 'Dragoncito', 'Búho', 'Zorrito', 'Axolote', 'Pingüino', 'Fantasma amistoso'],
  efecto: ['Estela', 'Explosión', 'Anillo', 'Lluvia', 'Destello', 'Onda', 'Rastro', 'Salpicadura'],
  emote: ['Baile', 'Saludo', 'Giro', 'Pose', 'Reverencia', 'Celebración', 'Ola', 'Flexión'],
  badge: ['Insignia', 'Medalla', 'Emblema', 'Sello', 'Estrella', 'Escudo'],
  muerte: ['Desvanecimiento', 'Explosión final', 'Ascensión', 'Caída teatral', 'Polvo estelar', 'Último suspiro', 'Rebobinado', 'Pantallazo final'],
  kill: ['Remate', 'Golpe final', 'Confeti letal', 'Rayo de victoria', 'Marca del cazador', 'Fin del duelo'],
  meme: ['Modo serio', 'Cara de circunstancia', 'Esto no ha pasado', 'Confía, soy pro', 'Lag mental', 'A mimir', 'Se viene', 'Clásico'],
};
const SUFFIX = ['de la Luna', 'del Vacío', 'de Medianoche', 'del Eclipse', 'de las Estrellas', 'del Amanecer',
  'de Cristal', 'del Bosque', 'del Volcán', 'del Océano', 'de Neón', 'del Invierno', 'de la Galaxia',
  'del Desierto', 'de la Tormenta', 'del Silencio', 'de la Victoria', 'del Caos', 'de la Calma', 'del Trueno'];
const MEME_LINES = [
  'POV: dijiste «una partida más» hace tres horas', 'Esto en mi cabeza se veía épico',
  'Confía, llevo jugando desde ayer', 'El lag me ha traicionado (otra vez)',
  'No era un hoyo, era una entrada secreta', 'Modo serio activado (no funciona)',
  'Se ha caído solo, yo no he tocado nada', 'A mimir, mañana se gana',
  'Esto cuenta como estrategia', 'Casi, casi… bueno, no tan casi',
  'La lava me ha mirado mal', 'Speedrun de perder con estilo',
  'Mi gato pisó el teclado, seguro', 'Esto lo he hecho a propósito',
  'Nivel de confianza: 100%. Nivel de puntería: otro tema', 'Se viene el remontadón',
];

function hashSeed(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
function rng(seed) {
  let state = seed || 1;
  return () => {
    state |= 0; state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function pick(rand, arr) { return arr[Math.floor(rand() * arr.length)]; }
function rarityRoll(rand) {
  const r = rand();
  if (r < 0.42) return 'Common';
  if (r < 0.68) return 'Uncommon';
  if (r < 0.85) return 'Rare';
  if (r < 0.94) return 'Epic';
  if (r < 0.985) return 'Legendary';
  if (r < 0.997) return 'Mythic';
  return 'Exclusive';
}
function texSize(category) {
  if (category === 'capa' || category === 'alas') return { width: 64, height: 32 };
  if (category === 'aura' || category === 'efecto' || category === 'muerte' || category === 'kill') return { width: 32, height: 32 };
  return { width: 64, height: 64 };
}
function definitionFor(category, rand, pattern, seedText) {
  const texture = { ...texSize(category), pattern, seed: seedText };
  const particle = pick(rand, PARTICLES);
  const count = 12 + Math.floor(rand() * 70);
  const base = { texture, material: pick(rand, MATERIALS), animated: rand() < 0.45 };
  switch (category) {
    case 'aura': return { kind: 'particles', particle, shape: pick(rand, ['orbit', 'ring', 'spiral', 'sphere', 'disc', 'tilted-ring', 'galaxy-spiral']), count, radius: 0.7 + rand() * 0.9, speed: 0.01 + rand() * 0.06, trigger: 'always', ...base };
    case 'capa': return { kind: 'cape', frames: base.animated ? 8 : 1, frameMs: base.animated ? 120 : 0, ...base };
    case 'alas': return { kind: 'model', attach: 'back', cuboids: [cuboid([-14, 0, 2], [-2, 12, 3]), cuboid([2, 0, 2], [14, 12, 3])], flapSpeed: 0.6 + rand() * 1.6, ...base };
    case 'sombrero': return { kind: 'model', attach: 'head', cuboids: [cuboid([-5, 8, -5], [5, 14, 5])], ...base };
    case 'mascara': return { kind: 'model', attach: 'head', cuboids: [cuboid([-5, 3, -6], [5, 8, -5])], ...base };
    case 'mochila': return { kind: 'model', attach: 'back', cuboids: [cuboid([-5, 0, 3], [5, 10, 7])], ...base };
    case 'accesorio': return { kind: 'model', attach: 'shoulder-orbit', cuboids: [cuboid([-2, -2, -2], [2, 2, 2])], orbit: { radius: 12 + rand() * 6, speed: 0.3 + rand() * 0.9 }, ...base };
    case 'mascota': return { kind: 'pet', model: { attach: 'follow', cuboids: [cuboid([-4, 0, -4], [4, 7, 4])] }, follow: { distance: 18 + rand() * 10, bobAmplitude: 1 + rand() * 3, bobSpeed: 1 + rand() * 2 }, ...base };
    case 'efecto': return { kind: 'particles', particle, shape: pick(rand, ['trail', 'burst', 'ring', 'spiral']), count, radius: 0.3 + rand() * 1.2, speed: 0.02 + rand() * 0.1, trigger: pick(rand, ['walk', 'jump', 'land', 'spawn', 'victory']), ...base };
    case 'emote': {
      const amp = 50 + Math.floor(rand() * 90);
      return { kind: 'emote', durationMs: 1200 + Math.floor(rand() * 1800), loop: rand() < 0.5,
        keyframes: [kf(0, { body: [0, -amp / 4, 6], leftArm: [-amp - 40, 0, -30], rightArm: [-40, 0, 30], rootY: 0 }),
          kf(0.5, { body: [0, amp / 4, -6], leftArm: [-40, 0, -30], rightArm: [-amp - 40, 0, 30], rootY: 4 }),
          kf(1, { body: [0, -amp / 4, 6], leftArm: [-amp - 40, 0, -30], rightArm: [-40, 0, 30], rootY: 0 })], ...base };
    }
    case 'badge': return { kind: 'badge', shape: pick(rand, ['circle', 'moon', 'star', 'hexagon', 'shield', 'diamond']), glyph: pick(rand, ['☾', '★', '◆', '✦', '♛', 'M']), ...base };
    case 'muerte': return { kind: 'death_animation', trigger: 'death', particle, count: count + 30,
      shape: pick(rand, ['burst', 'spiral-up', 'ring', 'implosion', 'confetti', 'ghost-rise']),
      sound: pick(rand, SOUNDS), durationMs: 1200 + Math.floor(rand() * 2200),
      message: pick(rand, MEME_LINES), camera: pick(rand, ['slow-zoom-out', 'spin', 'tilt', 'none']), ...base };
    case 'kill': return { kind: 'kill_effect', trigger: 'kill', particle, count: count + 20,
      shape: pick(rand, ['burst', 'ring', 'lightning-strike', 'confetti', 'soul-rise']),
      sound: pick(rand, SOUNDS), durationMs: 800 + Math.floor(rand() * 1600),
      message: pick(rand, MEME_LINES), hitMarker: pick(rand, ['star', 'moon', 'cross', 'ring']), ...base };
    case 'meme': return { kind: 'meme', trigger: pick(rand, ['equip', 'kill', 'death', 'emote', 'manual']),
      text: pick(rand, MEME_LINES), particle, count: Math.floor(count / 2),
      sound: pick(rand, SOUNDS), durationMs: 1500 + Math.floor(rand() * 2000),
      bubble: pick(rand, ['speech', 'thought', 'banner', 'sign']), ...base };
    default: return { kind: 'model', attach: 'back', cuboids: [cuboid([-3, 0, 3], [3, 8, 6])], ...base };
  }
}

/** Item determinista por (categoría, índice 0..2499). light = sin icono. */
function itemAt(category, index, { light = false } = {}) {
  const curated = curatedByCategory[category] || [];
  if (index < curated.length) return curated[index];
  const rand = rng(hashSeed(`moonclient:${category}:${index}`));
  const noun = pick(rand, NOUNS[category]);
  const adj = pick(rand, ADJ);
  const suffix = pick(rand, SUFFIX);
  const variant = 1 + Math.floor(rand() * 99);
  const name = category === 'meme'
    ? `${noun} ${adj} ${variant}`
    : `${noun} ${adj} ${suffix}${rand() < 0.35 ? ` ${variant}` : ''}`;
  const rarity = rarityRoll(rand);
  const colors = pick(rand, PALETTES);
  const pattern = pick(rand, PATTERNS);
  const unlock = rarity === 'Exclusive'
    ? (category === 'badge' ? CONTRIBUTION : EVENT)
    : FREE;
  const item = {
    id: `${category}-${String(index + 1).padStart(4, '0')}`,
    name, category, slot: CATEGORIES[category].slot,
    rarity, rarityColor: RARITIES[rarity],
    description: category === 'meme'
      ? `Meme original de MoonClient: «${pick(rand, MEME_LINES)}»`
      : `${CATEGORIES[category].label.slice(0, -1)} ${adj.toLowerCase()} ${suffix.toLowerCase()}, gratis para todos.`,
    colors, free: true, unlock, source: 'catalog', index,
    definition: definitionFor(category, rand, pattern, `${category}:${index}`),
  };
  if (!light) item.icon = iconDataUri(item);
  return item;
}

let nameIndex = null;
function buildNameIndex() {
  nameIndex = [];
  for (const category of CATEGORY_KEYS) {
    for (let i = 0; i < PER_TYPE; i++) {
      const item = itemAt(category, i, { light: true });
      nameIndex.push({ category, index: i, id: item.id, rarity: item.rarity,
        haystack: `${item.name} ${item.description} ${category} ${item.rarity}`.toLowerCase()
          .normalize('NFD').replace(/[\u0300-\u036f]/g, '') });
    }
  }
  return nameIndex;
}
function catalogCounts() {
  const counts = {};
  for (const category of CATEGORY_KEYS) counts[category] = PER_TYPE;
  return { perType: PER_TYPE, types: CATEGORY_KEYS.length, totalCatalog: PER_TYPE * CATEGORY_KEYS.length, counts };
}
/** Página del catálogo virtual con búsqueda/filtros sin materializar 35.000 iconos. */
function catalogPage({ category = '', rarity = '', query = '', offset = 0, limit = 60 } = {}) {
  const q = String(query || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
  const off = Math.max(0, Math.floor(offset) || 0);
  const lim = Math.max(1, Math.min(240, Math.floor(limit) || 60));
  let matches;
  if (!q && !rarity) {
    const cats = category && CATEGORIES[category] ? [category] : CATEGORY_KEYS;
    const total = cats.length * PER_TYPE;
    const items = [];
    let skipped = 0;
    for (const cat of cats) {
      for (let i = 0; i < PER_TYPE && items.length < lim; i++) {
        if (skipped < off) { skipped++; continue; }
        items.push(itemAt(cat, i));
      }
      if (items.length >= lim) break;
      if (skipped < off) skipped = Math.min(off, skipped + PER_TYPE - (skipped % PER_TYPE || 0));
    }
    // Recalculo simple y correcto del desplazamiento entre categorías:
    if (cats.length > 1 && off >= PER_TYPE) {
      items.length = 0;
      let remaining = off;
      for (const cat of cats) {
        if (remaining >= PER_TYPE) { remaining -= PER_TYPE; continue; }
        for (let i = remaining; i < PER_TYPE && items.length < lim; i++) items.push(itemAt(cat, i));
        remaining = 0;
        if (items.length >= lim) break;
      }
    }
    matches = { items, total };
  } else {
    const index = nameIndex || buildNameIndex();
    const found = index.filter((e) =>
      (!category || e.category === category)
      && (!rarity || e.rarity === rarity)
      && (!q || e.haystack.includes(q)));
    matches = {
      total: found.length,
      items: found.slice(off, off + lim).map((e) => itemAt(e.category, e.index)),
    };
  }
  return { ...matches, offset: off, limit: lim, rarities: RARITIES, categories: CATEGORIES, ...catalogCounts() };
}

function catalogItem(id) {
  if (curatedById.has(id)) return curatedById.get(id);
  const m = /^([a-z]+)-(\d{4})$/.exec(String(id || ''));
  if (!m || !CATEGORIES[m[1]]) return null;
  const index = parseInt(m[2], 10) - 1;
  if (index < 0 || index >= PER_TYPE) return null;
  return itemAt(m[1], index);
}

/* Compatibilidad: CATALOG = solo los 60 curados (los 35.000 son virtuales). */
const CATALOG = CURATED;

module.exports = {
  CATALOG, CURATED, RARITIES, catalogItem, iconDataUri,
  CATEGORIES, CATEGORY_KEYS, PER_TYPE, itemAt, catalogPage, catalogCounts,
};
