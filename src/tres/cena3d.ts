// O tabuleiro em 3D: monta a cena, anima os lances e devolve os cliques.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import gsap from 'gsap';
import type { Evento, Figura } from '../animacao/pecas.ts';
import { sons } from '../animacao/som.ts';
import { corDaPeca, PECAS, tipoDaPeca } from '../xadrez/regras.ts';
import type { Tipo, Turno } from '../xadrez/regras.ts';
import { texturaDaMoldura, texturaDoTampo } from './madeira.ts';
import { geometriaDaPeca } from './pecas3d.ts';

export interface Quadro {
  figuras: Figura[];
  evento: Evento | null;
  n: number;
  invertido: boolean;
  escolhida: number | null;
  destinos: { casa: number; captura: boolean }[];
  emXeque: number | null;
  cinema: boolean;
  desistiu: Turno | null;
}

/** `corpo` gira e tomba em torno da base; `grupo` anda pelo tabuleiro. */
interface Boneco {
  grupo: THREE.Group;
  corpo: THREE.Group;
  malha: THREE.Mesh<THREE.BufferGeometry, THREE.MeshPhysicalMaterial>;
  peca: string;
  casa: number;
}

interface Caco {
  malha: THREE.Mesh;
  v: THREE.Vector3;
  giro: THREE.Vector3;
  idade: number;
  tamanho: number;
}

const LADO = 9.2;
/** Inclinação e distância da câmera parada: de cima o bastante para uma fila não tampar a outra. */
const POLAR = 0.54;
const RAIO = 18.4;
const TAMANHO = 0.94;
const xz = (casa: number) => ({ x: (casa % 8) - 3.5, z: Math.floor(casa / 8) - 3.5 });
const calmo = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const ALTURA: Record<Tipo, number> = { peao: 0.9, torre: 1, cavalo: 1.2, bispo: 1.4, dama: 1.6, rei: 1.9 };

export class Cena3D {
  private renderer: THREE.WebGLRenderer;
  private cena = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(32, 1, 0.1, 100);
  /** Para onde a câmera olha e de onde: o GSAP mexe nesses números. */
  private vista = { azimute: 0, polar: POLAR, raio: RAIO, x: 0, y: 0, z: 0.2 };
  /** Quanto a pessoa girou arrastando, somado ao lado do tabuleiro. */
  private girada = { azimute: 0, polar: POLAR };
  private tremor = { forca: 0 };
  /** 1 é a velocidade normal; menor que 1, câmera lenta. */
  private ritmo = { valor: 1 };
  private bonecos = new Map<string, Boneco>();
  private geometrias = new Map<Tipo, THREE.BufferGeometry>();
  private materiais: Record<Turno, THREE.MeshPhysicalMaterial>;
  private dourado: THREE.MeshPhysicalMaterial;
  private cacos: Caco[] = [];
  private cacoGeometria = new THREE.TetrahedronGeometry(0.11);
  private marcas = new THREE.Group();
  private efeitos = new THREE.Group();
  private linhaDoTempo: gsap.core.Timeline | null = null;
  private anterior: { n: number; invertido: boolean; desistiu: Turno | null } | null = null;
  private figuras: Figura[] = [];
  private relogio = new THREE.Timer();
  private raio = new THREE.Raycaster();
  private descartaveis: { dispose(): void }[] = [];
  private observador: ResizeObserver;
  private ponteiro: { x: number; y: number; azimute: number; polar: number; arrastou: boolean } | null = null;
  private alvo: HTMLElement;
  private aoClicar: (casa: number) => void;

  constructor(alvo: HTMLElement, aoClicar: (casa: number) => void) {
    this.alvo = alvo;
    this.aoClicar = aoClicar;
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.shadowMap.enabled = true;
    alvo.append(this.renderer.domElement);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const sala = new RoomEnvironment();
    const ambiente = pmrem.fromScene(sala, 0.04);
    this.cena.environment = ambiente.texture;
    this.cena.environmentIntensity = 0.45;
    sala.dispose();
    pmrem.dispose();
    this.descartaveis.push(ambiente);

    const sol = new THREE.DirectionalLight(0xfff0dc, 1.9);
    sol.position.set(-5, 11, 4);
    sol.castShadow = true;
    sol.shadow.mapSize.set(2048, 2048);
    Object.assign(sol.shadow.camera, { left: -7, right: 7, top: 7, bottom: -7, far: 30 });
    sol.shadow.bias = -0.0002;
    sol.shadow.normalBias = 0.02;
    sol.shadow.radius = 4;
    const contraluz = new THREE.DirectionalLight(0x9db8ff, 1.1);
    contraluz.position.set(6, 4, -7);
    this.cena.add(sol, contraluz, this.marcas, this.efeitos);

    this.materiais = {
      brancas: this.guardar(new THREE.MeshPhysicalMaterial({ color: 0xd8c49a, roughness: 0.36, clearcoat: 0.6, clearcoatRoughness: 0.25 })),
      pretas: this.guardar(new THREE.MeshPhysicalMaterial({ color: 0x2c201b, roughness: 0.3, clearcoat: 0.9, clearcoatRoughness: 0.2 })),
    };
    this.dourado = this.guardar(new THREE.MeshPhysicalMaterial({ color: 0xe0b45a, roughness: 0.22, metalness: 1 }));
    this.descartaveis.push(this.cacoGeometria);
    this.montarTabuleiro();

    const tela = this.renderer.domElement;
    tela.addEventListener('pointerdown', this.tocar);
    tela.addEventListener('pointermove', this.mover);
    tela.addEventListener('pointerup', this.soltar);
    tela.addEventListener('pointercancel', this.cancelar);

    this.observador = new ResizeObserver(() => this.ajustar());
    this.observador.observe(alvo);
    this.ajustar();
    this.renderer.setAnimationLoop(this.desenhar);
  }

  private guardar<T extends { dispose(): void }>(item: T): T {
    this.descartaveis.push(item);
    return item;
  }

  private montarTabuleiro() {
    const tampo = this.guardar(texturaDoTampo());
    const borda = this.guardar(texturaDaMoldura(LADO));
    const lateral = this.guardar(new THREE.MeshStandardMaterial({ color: 0x2c1b12, roughness: 0.5 }));
    const cima = this.guardar(new THREE.MeshPhysicalMaterial({ map: borda, roughness: 0.42, clearcoat: 0.4 }));
    const caixa = new THREE.Mesh(this.guardar(new THREE.BoxGeometry(LADO, 0.5, LADO)), [lateral, lateral, cima, lateral, lateral, lateral]);
    caixa.position.y = -0.27;
    caixa.receiveShadow = true;
    const casas = new THREE.Mesh(
      this.guardar(new THREE.PlaneGeometry(8, 8)),
      this.guardar(new THREE.MeshPhysicalMaterial({ map: tampo, roughness: 0.38, clearcoat: 0.45, clearcoatRoughness: 0.3 })),
    );
    casas.rotation.x = -Math.PI / 2;
    casas.receiveShadow = true;
    this.cena.add(caixa, casas);
  }

  private ajustar() {
    const { clientWidth: l, clientHeight: a } = this.alvo;
    if (!l || !a) return;
    this.renderer.setSize(l, a, false);
    this.camera.aspect = l / a;
    this.camera.updateProjectionMatrix();
  }

  // ---------- Peças ----------

  private criar(figura: Figura): Boneco {
    const tipo = tipoDaPeca(figura.peca)!;
    const cor = corDaPeca(figura.peca)!;
    let geometria = this.geometrias.get(tipo);
    if (!geometria) {
      geometria = this.guardar(geometriaDaPeca(tipo));
      this.geometrias.set(tipo, geometria);
    }
    const malha = new THREE.Mesh(geometria, this.materiais[cor]);
    malha.castShadow = true;
    malha.receiveShadow = true;
    // O cavalo olha para a frente e um pouco para o meio, para mostrar o perfil.
    if (tipo === 'cavalo') malha.rotation.y = (cor === 'brancas' ? -1 : 1) * (figura.casa % 8 < 4 ? 2.6 : 0.55);
    malha.scale.setScalar(TAMANHO);
    const corpo = new THREE.Group();
    corpo.add(malha);
    const grupo = new THREE.Group();
    grupo.add(corpo);
    const { x, z } = xz(figura.casa);
    grupo.position.set(x, 0, z);
    this.cena.add(grupo);
    const boneco = { grupo, corpo, malha, peca: figura.peca, casa: figura.casa };
    malha.userData.boneco = boneco;
    this.bonecos.set(figura.id, boneco);
    return boneco;
  }

  private remover(id: string) {
    const boneco = this.bonecos.get(id);
    if (!boneco) return;
    this.cena.remove(boneco.grupo);
    this.bonecos.delete(id);
  }

  private endireitar(b: Boneco) {
    b.corpo.position.set(0, 0, 0);
    b.corpo.rotation.set(0, 0, 0);
    b.malha.position.set(0, 0, 0);
    b.corpo.scale.setScalar(1);
    b.malha.material = this.materiais[corDaPeca(b.peca)!];
  }

  private trocarDesenho(id: string, figura: Figura) {
    this.remover(id);
    return this.criar(figura);
  }

  // ---------- Quadro novo ----------

  atualizar(q: Quadro) {
    this.figuras = q.figuras;
    const antes = this.anterior;
    this.anterior = { n: q.n, invertido: q.invertido, desistiu: q.desistiu };
    const lado = q.invertido ? Math.PI : 0;

    if (!antes) {
      this.vista.azimute = lado;
      this.entrar(q);
    } else if (antes.invertido !== q.invertido) {
      this.girada.azimute = 0;
      gsap.to(this.vista, { azimute: lado, duration: calmo() ? 0 : 1.2, ease: 'power3.inOut' });
      if (antes.n !== q.n) this.arrumar(q);
    } else if (antes.n !== q.n) {
      if (q.n === 0) this.entrar(q);
      else if (q.n === antes.n + 1 && q.evento && !calmo()) this.animar(q);
      else {
        this.arrumar(q);
        if (q.n === antes.n + 1 && q.evento) (q.evento.capturada ? sons.captura : sons.lance)();
      }
    }
    if (q.desistiu && antes?.desistiu !== q.desistiu) this.desistir(q.desistiu);
    this.marcar(q);
  }

  private parar() {
    this.linhaDoTempo?.progress(1).kill();
    this.linhaDoTempo = null;
    gsap.killTweensOf([this.ritmo, this.tremor]);
    this.ritmo.valor = 1;
    this.tremor.forca = 0;
    this.efeitos.clear();
  }

  private voltarCamera(duracao = 0.8) {
    gsap.to(this.vista, {
      azimute: this.anterior?.invertido ? Math.PI : 0,
      polar: this.girada.polar, raio: RAIO, x: 0, y: 0, z: 0.2,
      duration: duracao, ease: 'power2.inOut', overwrite: 'auto',
    });
  }

  /** Coloca cada peça no lugar, deslizando (desfazer e afins). */
  private arrumar(q: Quadro) {
    this.parar();
    this.voltarCamera(0.6);
    const vivas = new Set(q.figuras.map((f) => f.id));
    for (const id of [...this.bonecos.keys()]) if (!vivas.has(id)) this.remover(id);
    for (const figura of q.figuras) {
      let b = this.bonecos.get(figura.id);
      if (b && b.peca !== figura.peca) b = this.trocarDesenho(figura.id, figura);
      const nova = !b;
      b ??= this.criar(figura);
      gsap.killTweensOf([b.grupo.position, b.corpo.position, b.corpo.rotation, b.corpo.scale]);
      this.endireitar(b);
      b.casa = figura.casa;
      const { x, z } = xz(figura.casa);
      gsap.to(b.grupo.position, { x, y: 0, z, duration: calmo() ? 0 : 0.6, ease: 'power3.inOut' });
      if (nova && !calmo()) gsap.from(b.corpo.scale, { x: 0, y: 0, z: 0, duration: 0.5, ease: 'back.out(1.7)' });
    }
  }

  /** Partida nova: a câmera dá meia volta e as peças caem. */
  private entrar(q: Quadro) {
    this.parar();
    for (const id of [...this.bonecos.keys()]) this.remover(id);
    const bonecos = q.figuras.map((f) => this.criar(f));
    const lado = q.invertido ? Math.PI : 0;
    this.girada = { azimute: 0, polar: POLAR };
    if (calmo()) {
      Object.assign(this.vista, { azimute: lado, polar: POLAR, raio: RAIO });
      return;
    }
    const tl = gsap.timeline();
    this.linhaDoTempo = tl;
    tl.fromTo(
      this.vista,
      { azimute: lado - 1.4, polar: 0.2, raio: 27, x: 0, y: 0, z: 0.2 },
      { azimute: lado, polar: POLAR, raio: RAIO, duration: 2, ease: 'power3.out' },
      0,
    );
    for (const b of bonecos) {
      const { x, z } = xz(b.casa);
      const atraso = 0.15 + Math.abs(x) * 0.06 + (3.5 - Math.abs(z)) * 0.18;
      tl.from(b.grupo.position, { y: 7, duration: 0.8, ease: 'bounce.out' }, atraso);
      tl.from(b.corpo.scale, { x: 0, y: 0, z: 0, duration: 0.25 }, atraso);
    }
  }

  // ---------- O lance ----------

  private animar(q: Quadro) {
    this.parar();
    const e = q.evento!;
    const boneco = this.bonecos.get(e.id);
    if (!boneco) return this.arrumar(q);
    for (const b of this.bonecos.values()) {
      gsap.killTweensOf([b.grupo.position, b.corpo.position, b.corpo.rotation, b.corpo.scale]);
      this.endireitar(b);
      const { x, z } = xz(b.casa);
      b.grupo.position.set(x, 0, z);
    }
    const tipo = tipoDaPeca(e.peca)!;
    const de = xz(e.de);
    const para = xz(e.para);
    const distancia = Math.hypot(para.x - de.x, para.z - de.z);
    const vitima = e.capturada ? this.bonecos.get(e.capturada.id) : null;
    const tl = gsap.timeline({ onUpdate: () => void tl.timeScale(this.ritmo.valor) });
    this.linhaDoTempo = tl;
    boneco.casa = e.para;

    // A câmera chega perto de onde a ação acontece.
    if (q.cinema && (vitima || e.xeque || e.promocao)) {
      gsap.to(this.vista, {
        azimute: (q.invertido ? Math.PI : 0) + (para.x >= de.x ? -0.45 : 0.45),
        polar: 1.0, raio: 11.5, x: para.x * 0.8, y: 0.4, z: para.z * 0.8,
        duration: 0.7, ease: 'power2.inOut', overwrite: 'auto',
      });
    }

    let impacto: number;
    const salto = tipo === 'cavalo';
    if (vitima) {
      // Sobe, paira um instante e desce em cima do adversário.
      const alto = ALTURA[tipoDaPeca(e.capturada!.peca)!] + (salto ? 1.5 : 1);
      tl.to(boneco.grupo.position, { y: alto, duration: 0.34, ease: 'power2.out' }, 0);
      tl.to(boneco.grupo.position, { x: para.x, z: para.z, duration: 0.46, ease: 'power2.inOut' }, 0.1);
      if (tipo === 'dama') tl.to(boneco.corpo.rotation, { y: Math.PI * 4, duration: 0.7, ease: 'power2.in' }, 0);
      tl.to(boneco.grupo.position, { y: 0, duration: 0.16, ease: 'power3.in' }, 0.66);
      impacto = 0.8;
      if (q.cinema) {
        gsap.timeline().to(this.ritmo, { valor: 0.3, duration: 0.15, delay: 0.55 }).to(this.ritmo, { valor: 1, duration: 0.5, delay: 0.45 });
      }
    } else {
      const voo = salto ? 0.6 : 0.3 + distancia * 0.05;
      const alto = salto ? 1.7 : tipo === 'peao' ? 0.25 : 0.4;
      tl.to(boneco.grupo.position, { x: para.x, z: para.z, duration: voo, ease: 'power2.inOut' }, 0);
      tl.to(boneco.grupo.position, { y: alto, duration: voo * 0.5, ease: 'power2.out' }, 0);
      tl.to(boneco.grupo.position, { y: 0, duration: voo * 0.5, ease: 'power2.in' }, voo * 0.5);
      // Inclina para onde vai.
      tl.to(boneco.corpo.rotation, { x: (para.z - de.z) * 0.04, z: -(para.x - de.x) * 0.04, duration: voo * 0.4 }, 0);
      tl.to(boneco.corpo.rotation, { x: 0, z: 0, duration: voo * 0.6, ease: 'back.out(2)' }, voo * 0.4);
      impacto = voo;
    }

    tl.to(boneco.corpo.scale, { x: 1.1, y: 0.86, z: 1.1, duration: 0.07 }, impacto);
    tl.to(boneco.corpo.scale, { x: 1, y: 1, z: 1, duration: 0.4, ease: 'elastic.out(1, 0.45)' }, impacto + 0.07);
    tl.call(
      () => {
        this.onda(para.x, para.z, vitima ? 0xffd76a : 0xffffff, vitima ? 2.4 : 0.9, vitima ? 0.9 : 0.35);
        if (vitima) {
          this.estilhacar(vitima, para.x - de.x, para.z - de.z);
          this.remover(e.capturada!.id);
          sons.captura();
          gsap.fromTo(this.tremor, { forca: tipo === 'peao' ? 0.08 : 0.2 }, { forca: 0, duration: 0.5 });
        } else if (e.torre) sons.roque();
        else sons.lance();
      },
      undefined,
      impacto,
    );

    if (e.torre) {
      const torre = this.bonecos.get(e.torre.id)!;
      const fim = xz(e.torre.para);
      torre.casa = e.torre.para;
      tl.to(torre.grupo.position, { x: fim.x, z: fim.z, duration: 0.6, ease: 'power2.inOut' }, 0.1);
      tl.to(torre.grupo.position, { y: 2.1, duration: 0.3, ease: 'power2.out' }, 0.1);
      tl.to(torre.grupo.position, { y: 0, duration: 0.3, ease: 'power2.in' }, 0.4);
    }

    if (e.promocao) {
      tl.call(() => { this.facho(para.x, para.z); sons.promocao(); }, undefined, impacto + 0.05);
      tl.to(boneco.grupo.position, { y: 0.9, duration: 0.3, ease: 'power2.out' }, impacto + 0.1);
      tl.to(boneco.corpo.scale, { x: 0, y: 0, z: 0, duration: 0.2 }, impacto + 0.25);
      tl.call(
        () => {
          const nova = this.trocarDesenho(e.id, { id: e.id, peca: e.promocao!, casa: e.para });
          nova.grupo.position.set(para.x, 0.9, para.z);
          gsap.from(nova.corpo.scale, { x: 0, y: 0, z: 0, duration: 0.45, ease: 'back.out(2.5)' });
          gsap.from(nova.corpo.rotation, { y: -Math.PI * 2, duration: 0.6, ease: 'power3.out' });
          gsap.to(nova.grupo.position, { y: 0, duration: 0.5, delay: 0.35, ease: 'bounce.out' });
        },
        undefined,
        impacto + 0.46,
      );
    }

    if (e.xeque && e.rei !== null) this.cenaDeXeque(tl, q, impacto);
    if (!e.mate) tl.call(() => this.voltarCamera(), undefined, impacto + (vitima || e.xeque || e.promocao ? 0.75 : 0.1));
  }

  private cenaDeXeque(tl: gsap.core.Timeline, q: Quadro, impacto: number) {
    const e = q.evento!;
    const casaDoRei = e.rei!;
    const fim = xz(casaDoRei);
    const figura = q.figuras.find((f) => f.casa === casaDoRei)!;
    tl.call(
      () => {
        for (const a of e.atacantes) this.feixe(xz(a), fim);
        this.onda(fim.x, fim.z, 0xff3b30, 2, 0.9);
        if (!e.mate) sons.xeque();
      },
      undefined,
      impacto + 0.15,
    );
    const rei = () => this.bonecos.get(figura.id);
    const corpo = rei()?.corpo;
    if (!corpo) return;
    if (!e.mate) {
      tl.to(corpo.rotation, { keyframes: { z: [0, -0.14, 0.12, -0.08, 0.05, 0] }, duration: 0.6, ease: 'none' }, impacto + 0.4);
      return;
    }

    // Xeque-mate: a câmera vai até o rei, ele balança e tomba.
    const vencedor = corDaPeca(e.peca)!;
    if (q.cinema) {
      tl.call(
        () => {
          gsap.to(this.vista, {
            // De cima o bastante para as peças da frente não esconderem o rei.
            azimute: (q.invertido ? Math.PI : 0) + 0.55, polar: 0.72, raio: 10, x: fim.x, y: 0.4, z: fim.z,
            duration: 1.1, ease: 'power2.inOut', overwrite: 'auto',
          });
        },
        undefined,
        impacto + 0.5,
      );
    }
    tl.to(corpo.rotation, { keyframes: { z: [0, -0.16, 0.14, -0.1, 0] }, duration: 0.8, ease: 'none' }, impacto + 0.9);
    this.tombar(tl, rei()!, impacto + 1.8);
    tl.call(
      () => {
        const outro = q.figuras.find((f) => f.peca === PECAS[vencedor].rei)!;
        const b = this.bonecos.get(outro.id)!;
        b.malha.material = this.dourado;
        this.facho(b.grupo.position.x, b.grupo.position.z);
        gsap.to(b.grupo.position, { keyframes: [{ y: 0.7 }, { y: 0 }], duration: 0.7 });
        sons.fim();
      },
      undefined,
      impacto + 2.7,
    );
    tl.call(() => this.voltarCamera(2.2), undefined, impacto + 3.2);
  }

  /** Derruba a peça girando na quina da base. */
  private tombar(tl: gsap.core.Timeline, b: Boneco, quando: number) {
    const raio = 0.34;
    const lado = b.grupo.position.x < 0 ? 1 : -1;
    // O ponto de giro passa para a quina: o grupo interno anda e a malha volta.
    tl.call(() => { b.corpo.position.x = lado * raio; b.malha.position.x = -lado * raio; }, undefined, quando);
    tl.to(b.corpo.rotation, { z: -lado * 1.45, duration: 0.8, ease: 'bounce.out' }, quando + 0.01);
    tl.call(
      () => {
        sons.queda();
        this.onda(b.grupo.position.x + lado * 1.2, b.grupo.position.z, 0xff3b30, 1.8, 0.8);
        gsap.fromTo(this.tremor, { forca: 0.16 }, { forca: 0, duration: 0.6 });
      },
      undefined,
      quando + 0.3,
    );
  }

  private desistir(cor: Turno) {
    const figura = this.figuras.find((f) => f.peca === PECAS[cor].rei);
    const b = figura && this.bonecos.get(figura.id);
    if (!b) return;
    const tl = gsap.timeline();
    this.linhaDoTempo = tl;
    this.tombar(tl, b, 0.1);
  }

  // ---------- Efeitos ----------

  private sumir(objeto: THREE.Mesh, material: THREE.Material) {
    this.efeitos.remove(objeto);
    objeto.geometry.dispose();
    material.dispose();
  }

  private brilho(cor: number, opacidade = 1) {
    return new THREE.MeshBasicMaterial({
      color: cor, transparent: true, opacity: opacidade, depthWrite: false,
      blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false,
    });
  }

  private onda(x: number, z: number, cor: number, ate: number, dura: number) {
    const material = this.brilho(cor, 0.85);
    const anel = new THREE.Mesh(new THREE.RingGeometry(0.4, 0.48, 48), material);
    anel.rotation.x = -Math.PI / 2;
    anel.position.set(x, 0.02, z);
    this.efeitos.add(anel);
    gsap.fromTo(anel.scale, { x: 0.4, y: 0.4 }, { x: ate, y: ate, duration: dura, ease: 'power2.out' });
    gsap.to(material, { opacity: 0, duration: dura, ease: 'power1.in', onComplete: () => this.sumir(anel, material) });
  }

  private facho(x: number, z: number) {
    const material = this.brilho(0xffd76a, 0);
    const luz = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 7, 32, 1, true), material);
    luz.position.set(x, 3.5, z);
    this.efeitos.add(luz);
    gsap
      .timeline({ onComplete: () => this.sumir(luz, material) })
      .to(material, { opacity: 0.55, duration: 0.2 })
      .to(material, { opacity: 0, duration: 0.8 }, '+=0.25')
      .to(luz.scale, { x: 0.1, z: 0.1, duration: 0.8 }, '<');
  }

  private feixe(de: { x: number; z: number }, para: { x: number; z: number }) {
    const material = this.brilho(0xff3b30, 0.9);
    const comprimento = Math.hypot(para.x - de.x, para.z - de.z);
    const barra = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.03, 1).translate(0, 0, 0.5), material);
    barra.position.set(de.x, 0.04, de.z);
    barra.rotation.y = Math.atan2(para.x - de.x, para.z - de.z);
    this.efeitos.add(barra);
    gsap
      .timeline({ onComplete: () => this.sumir(barra, material) })
      .fromTo(barra.scale, { z: 0.01 }, { z: comprimento, duration: 0.3, ease: 'power3.in' })
      .to(material, { opacity: 0, duration: 0.7 }, '+=0.6');
  }

  private estilhacar(b: Boneco, dx: number, dz: number) {
    const norma = Math.hypot(dx, dz) || 1;
    const altura = ALTURA[tipoDaPeca(b.peca)!];
    for (let i = 0; i < 70; i++) {
      const malha = new THREE.Mesh(this.cacoGeometria, b.malha.material);
      const y = Math.random() * altura;
      const a = Math.random() * Math.PI * 2;
      const r = Math.random() * 0.25;
      malha.position.set(b.grupo.position.x + Math.cos(a) * r, y, b.grupo.position.z + Math.sin(a) * r);
      const tamanho = 0.45 + Math.random() * 1.1;
      malha.scale.setScalar(tamanho);
      malha.castShadow = true;
      this.cena.add(malha);
      const forca = 1 + Math.random() * 3.5;
      this.cacos.push({
        malha,
        tamanho,
        idade: 0,
        v: new THREE.Vector3((dx / norma) * forca + Math.cos(a) * 2, 1.5 + Math.random() * 4, (dz / norma) * forca + Math.sin(a) * 2),
        giro: new THREE.Vector3(Math.random() * 12 - 6, Math.random() * 12 - 6, Math.random() * 12 - 6),
      });
    }
  }

  private moverCacos(dt: number) {
    this.cacos = this.cacos.filter((c) => {
      c.idade += dt;
      if (c.idade > 2.2) {
        this.cena.remove(c.malha);
        return false;
      }
      c.v.y -= 14 * dt;
      c.malha.position.addScaledVector(c.v, dt);
      c.malha.rotation.x += c.giro.x * dt;
      c.malha.rotation.y += c.giro.y * dt;
      c.malha.rotation.z += c.giro.z * dt;
      // Quica no tampo; fora dele, cai.
      const dentro = Math.abs(c.malha.position.x) < LADO / 2 && Math.abs(c.malha.position.z) < LADO / 2;
      if (dentro && c.malha.position.y < 0.05 && c.v.y < 0) {
        c.malha.position.y = 0.05;
        c.v.y *= -0.35;
        c.v.x *= 0.6;
        c.v.z *= 0.6;
        c.giro.multiplyScalar(0.6);
      }
      if (c.idade > 1.5) c.malha.scale.setScalar(c.tamanho * Math.max(0, (2.2 - c.idade) / 0.7));
      return true;
    });
  }

  // ---------- Marcas no chão ----------

  private marcar(q: Quadro) {
    for (const filho of this.marcas.children as THREE.Mesh<THREE.BufferGeometry, THREE.Material>[]) {
      filho.geometry.dispose();
      filho.material.dispose();
    }
    this.marcas.clear();
    const plana = (casa: number, geometria: THREE.BufferGeometry, cor: number, opacidade: number, y: number) => {
      const malha = new THREE.Mesh(
        geometria,
        new THREE.MeshBasicMaterial({ color: cor, transparent: true, opacity: opacidade, depthWrite: false, toneMapped: false }),
      );
      const { x, z } = xz(casa);
      malha.rotation.x = -Math.PI / 2;
      malha.position.set(x, y, z);
      this.marcas.add(malha);
      return malha;
    };
    if (q.evento) {
      for (const casa of [q.evento.de, q.evento.para]) plana(casa, new THREE.PlaneGeometry(1, 1), 0xf5dc3c, 0.33, 0.004);
    }
    if (q.escolhida !== null) plana(q.escolhida, new THREE.PlaneGeometry(1, 1), 0xffd700, 0.6, 0.006);
    q.destinos.forEach(({ casa, captura }) => {
      const geometria = captura ? new THREE.RingGeometry(0.4, 0.47, 40) : new THREE.CircleGeometry(0.15, 32);
      const marca = plana(casa, geometria, captura ? 0xe12d2d : 0x2f7d4a, 0.8, 0.01);
      gsap.from(marca.scale, { x: 0, y: 0, duration: 0.3, ease: 'back.out(2.5)' });
    });
    if (q.emXeque !== null) {
      const luz = plana(q.emXeque, new THREE.CircleGeometry(0.5, 40), 0xff2d20, 0.75, 0.008);
      luz.userData.pulsa = true;
    }
    // A peça escolhida fica levantada.
    for (const b of this.bonecos.values()) {
      const alvo = b.casa === q.escolhida ? 0.3 : 0;
      if (b.malha.position.y !== alvo) gsap.to(b.malha.position, { y: alvo, duration: 0.25, ease: 'back.out(2)' });
    }
  }

  // ---------- Ponteiro ----------

  private tocar = (e: PointerEvent) => {
    if (e.button !== 0) return;
    this.renderer.domElement.setPointerCapture(e.pointerId);
    this.ponteiro = { x: e.clientX, y: e.clientY, azimute: this.girada.azimute, polar: this.girada.polar, arrastou: false };
  };

  private mover = (e: PointerEvent) => {
    const p = this.ponteiro;
    if (!p) {
      if (e.pointerType === 'mouse') this.renderer.domElement.style.cursor = this.casaEm(e) === null ? 'grab' : 'pointer';
      return;
    }
    const dx = e.clientX - p.x;
    const dy = e.clientY - p.y;
    if (!p.arrastou && Math.hypot(dx, dy) < 6) return;
    p.arrastou = true;
    this.girada.azimute = p.azimute - dx * 0.008;
    this.girada.polar = Math.max(0.08, Math.min(1.2, p.polar - dy * 0.006));
    this.vista.polar = this.girada.polar;
  };

  private soltar = (e: PointerEvent) => {
    const p = this.ponteiro;
    this.ponteiro = null;
    if (!p || p.arrastou) return;
    const casa = this.casaEm(e);
    if (casa !== null) this.aoClicar(casa);
  };

  private cancelar = () => {
    this.ponteiro = null;
  };

  private casaEm(e: PointerEvent): number | null {
    const r = this.renderer.domElement.getBoundingClientRect();
    this.raio.setFromCamera(
      new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1),
      this.camera,
    );
    const malhas = [...this.bonecos.values()].map((b) => b.malha);
    const acerto = this.raio.intersectObjects(malhas, false)[0];
    if (acerto) return (acerto.object.userData.boneco as Boneco).casa;
    const ponto = this.raio.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), new THREE.Vector3());
    if (!ponto || Math.abs(ponto.x) >= 4 || Math.abs(ponto.z) >= 4) return null;
    return Math.floor(ponto.z + 4) * 8 + Math.floor(ponto.x + 4);
  }

  // ---------- Laço ----------

  private desenhar = () => {
    this.relogio.update();
    const dt = Math.min(this.relogio.getDelta(), 0.05);
    this.moverCacos(dt * this.ritmo.valor);
    for (const m of this.marcas.children as THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>[]) {
      if (m.userData.pulsa) m.material.opacity = 0.55 + Math.sin(this.relogio.getElapsed() * 7) * 0.25;
    }
    const v = this.vista;
    // Telas estreitas precisam de um pouco mais de distância.
    const raio = v.raio * Math.max(1, 1 / this.camera.aspect);
    const azimute = v.azimute + this.girada.azimute;
    const balanco = this.tremor.forca;
    this.camera.position.set(
      v.x + raio * Math.sin(v.polar) * Math.sin(azimute) + (Math.random() - 0.5) * balanco,
      v.y + raio * Math.cos(v.polar) + (Math.random() - 0.5) * balanco,
      v.z * Math.cos(azimute) + raio * Math.sin(v.polar) * Math.cos(azimute),
    );
    this.camera.lookAt(v.x, v.y, v.z * Math.cos(azimute));
    // De perto o tabuleiro passa das bordas: elas se desmancham em vez de cortar seco.
    this.alvo.classList.toggle('perto', v.raio < 15);
    this.renderer.render(this.cena, this.camera);
  };

  destruir() {
    this.parar();
    this.renderer.setAnimationLoop(null);
    this.observador.disconnect();
    this.cacos.forEach((c) => this.cena.remove(c.malha));
    this.marcas.traverse((o) => {
      if (o instanceof THREE.Mesh) {
        o.geometry.dispose();
        (o.material as THREE.Material).dispose();
      }
    });
    this.descartaveis.forEach((d) => d.dispose());
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    this.renderer.domElement.remove();
  }
}
