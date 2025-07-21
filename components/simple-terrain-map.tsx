"use client"

import type React from "react"
import { useRef, useMemo, useEffect, useState, useCallback } from "react"
import * as THREE from "three"

// Configuración del terreno
const TERRAIN_SIZE = 50
const TERRAIN_RESOLUTION = 100
const WATER_LEVEL = 0.5

// Configuración del barco
const BOAT_CONFIG = {
  maxSpeed: 15,
  acceleration: 25,
  deceleration: 0.92,
  rotationSpeed: 5,
  boatRadius: 0.8,
  collisionPushback: 0.8,
}

interface TerrainMapProps {
  showCollisions?: boolean
}

interface Obstacle {
  x: number
  z: number
  radius: number
  height: number
  type: "tree" | "rock"
}

const SimpleTerrainMap: React.FC<TerrainMapProps> = ({ showCollisions: initialShowCollisions = false }) => {
  const mountRef = useRef<HTMLDivElement>(null)
  const sceneRef = useRef<THREE.Scene | null>(null)
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null)
  const frameRef = useRef<number>(0)
  const collisionGroupRef = useRef<THREE.Group | null>(null)
  const waterRef = useRef<THREE.Mesh | null>(null)

  // Estado local para mostrar/ocultar colisiones
  const [showCollisions, setShowCollisions] = useState(initialShowCollisions)

  // Estado de la cámara para zoom
  const cameraState = useRef({
    distance: 30,
    height: 20,
    autoFollow: true,
  })

  // Estados del barco
  const [keys, setKeys] = useState({
    forward: false,
    backward: false,
    left: false,
    right: false,
  })

  const boatState = useRef({
    x: 0,
    z: 0,
    rotation: 0,
    speed: 0,
    rotationVelocity: 0,
  })

  // Generar terreno y obstáculos una sola vez
  const { terrainData, obstacles, heightMap } = useMemo(() => {
    const geometry = new THREE.PlaneGeometry(TERRAIN_SIZE, TERRAIN_SIZE, TERRAIN_RESOLUTION, TERRAIN_RESOLUTION)
    const positions = geometry.attributes.position.array as Float32Array
    const heightMap: number[][] = Array(TERRAIN_RESOLUTION + 1)
      .fill(null)
      .map(() => Array(TERRAIN_RESOLUTION + 1).fill(0))

    // Generar alturas del terreno
    for (let i = 0; i < positions.length; i += 3) {
      const x = positions[i]
      const y = positions[i + 1]

      const elevation =
        Math.sin(x * 0.3) * Math.cos(y * 0.3) * 2 + Math.sin(x * 0.1) * Math.cos(y * 0.1) * 4 + Math.random() * 0.5

      const height = Math.max(0, elevation)
      positions[i + 2] = height

      // Guardar en el mapa de alturas
      const gridX = Math.floor(((x + TERRAIN_SIZE / 2) / TERRAIN_SIZE) * TERRAIN_RESOLUTION)
      const gridZ = Math.floor(((y + TERRAIN_SIZE / 2) / TERRAIN_SIZE) * TERRAIN_RESOLUTION)
      if (gridX >= 0 && gridX <= TERRAIN_RESOLUTION && gridZ >= 0 && gridZ <= TERRAIN_RESOLUTION) {
        heightMap[gridX][gridZ] = height
      }
    }

    geometry.computeVertexNormals()

    // Generar colores del terreno
    const colors = new Float32Array(positions.length)
    for (let i = 0; i < positions.length; i += 3) {
      const height = positions[i + 2]
      const colorIndex = i

      if (height < WATER_LEVEL) {
        // Bajo el agua - arena
        colors[colorIndex] = 0.76
        colors[colorIndex + 1] = 0.7
        colors[colorIndex + 2] = 0.5
      } else if (height < 2) {
        // Pasto
        colors[colorIndex] = 0.2 + height * 0.1
        colors[colorIndex + 1] = 0.6 + height * 0.1
        colors[colorIndex + 2] = 0.2
      } else if (height < 4) {
        // Colinas
        colors[colorIndex] = 0.3
        colors[colorIndex + 1] = 0.5
        colors[colorIndex + 2] = 0.1
      } else {
        // Montañas
        colors[colorIndex] = 0.6
        colors[colorIndex + 1] = 0.4
        colors[colorIndex + 2] = 0.2
      }
    }

    geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3))

    // Generar obstáculos solo en tierra
    const obstacleList: Obstacle[] = []

    // Función para verificar si una posición está en tierra
    const isLand = (x: number, z: number) => {
      const gridX = Math.floor(((x + TERRAIN_SIZE / 2) / TERRAIN_SIZE) * TERRAIN_RESOLUTION)
      const gridZ = Math.floor(((z + TERRAIN_SIZE / 2) / TERRAIN_SIZE) * TERRAIN_RESOLUTION)
      if (gridX >= 0 && gridX <= TERRAIN_RESOLUTION && gridZ >= 0 && gridZ <= TERRAIN_RESOLUTION) {
        return heightMap[gridX][gridZ] > WATER_LEVEL
      }
      return false
    }

    // Árboles
    let treeCount = 0
    while (treeCount < 30) {
      // Reducido de 50 a 30
      const x = (Math.random() - 0.5) * (TERRAIN_SIZE - 4)
      const z = (Math.random() - 0.5) * (TERRAIN_SIZE - 4)
      if (isLand(x, z)) {
        obstacleList.push({
          x,
          z,
          radius: 0.8,
          height: 2 + Math.random(),
          type: "tree",
        })
        treeCount++
      }
    }

    // Rocas
    let rockCount = 0
    while (rockCount < 15) {
      // Reducido de 25 a 15
      const x = (Math.random() - 0.5) * (TERRAIN_SIZE - 6)
      const z = (Math.random() - 0.5) * (TERRAIN_SIZE - 6)
      if (isLand(x, z)) {
        const scale = 0.3 + Math.random() * 0.5
        obstacleList.push({
          x,
          z,
          radius: scale * 1.2,
          height: scale,
          type: "rock",
        })
        rockCount++
      }
    }

    return { terrainData: geometry, obstacles: obstacleList, heightMap }
  }, [])

  // Función optimizada para obtener altura del terreno
  const getTerrainHeight = useCallback(
    (x: number, z: number): number => {
      const gridX = Math.floor(((x + TERRAIN_SIZE / 2) / TERRAIN_SIZE) * TERRAIN_RESOLUTION)
      const gridZ = Math.floor(((z + TERRAIN_SIZE / 2) / TERRAIN_SIZE) * TERRAIN_RESOLUTION)

      if (gridX >= 0 && gridX <= TERRAIN_RESOLUTION && gridZ >= 0 && gridZ <= TERRAIN_RESOLUTION) {
        return heightMap[gridX][gridZ]
      }
      return 0
    },
    [heightMap],
  )

  // Función de colisión mejorada
  const checkCollision = useCallback(
    (x: number, z: number): boolean => {
      // Verificar límites del mapa
      const mapLimit = TERRAIN_SIZE / 2 - 1
      if (x < -mapLimit || x > mapLimit || z < -mapLimit || z > mapLimit) {
        return true
      }

      // Verificar si está en tierra (no en agua)
      const height = getTerrainHeight(x, z)
      if (height > WATER_LEVEL) {
        return true
      }

      // Verificar colisión con obstáculos
      for (const obstacle of obstacles) {
        const distance = Math.sqrt((x - obstacle.x) ** 2 + (z - obstacle.z) ** 2)
        if (distance < BOAT_CONFIG.boatRadius + obstacle.radius) {
          return true
        }
      }

      return false
    },
    [obstacles, getTerrainHeight],
  )

  // Manejo de teclado y mouse
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      switch (event.code) {
        case "ArrowUp":
        case "KeyW":
          setKeys((prev) => ({ ...prev, forward: true }))
          event.preventDefault()
          break
        case "ArrowDown":
        case "KeyS":
          setKeys((prev) => ({ ...prev, backward: true }))
          event.preventDefault()
          break
        case "ArrowLeft":
        case "KeyA":
          setKeys((prev) => ({ ...prev, left: true }))
          event.preventDefault()
          break
        case "ArrowRight":
        case "KeyD":
          setKeys((prev) => ({ ...prev, right: true }))
          event.preventDefault()
          break
      }
    }

    const handleKeyUp = (event: KeyboardEvent) => {
      switch (event.code) {
        case "ArrowUp":
        case "KeyW":
          setKeys((prev) => ({ ...prev, forward: false }))
          break
        case "ArrowDown":
        case "KeyS":
          setKeys((prev) => ({ ...prev, backward: false }))
          break
        case "ArrowLeft":
        case "KeyA":
          setKeys((prev) => ({ ...prev, left: false }))
          break
        case "ArrowRight":
        case "KeyD":
          setKeys((prev) => ({ ...prev, right: false }))
          break
      }
    }

    // Control de zoom con rueda del mouse
    const handleWheel = (event: WheelEvent) => {
      event.preventDefault()
      const zoomSpeed = 2
      const cam = cameraState.current

      if (event.deltaY > 0) {
        // Zoom out
        cam.distance = Math.min(cam.distance + zoomSpeed, 100)
        cam.height = Math.min(cam.height + zoomSpeed * 0.5, 50)
      } else {
        // Zoom in
        cam.distance = Math.max(cam.distance - zoomSpeed, 10)
        cam.height = Math.max(cam.height - zoomSpeed * 0.5, 5)
      }
    }

    window.addEventListener("keydown", handleKeyDown)
    window.addEventListener("keyup", handleKeyUp)
    window.addEventListener("wheel", handleWheel, { passive: false })

    return () => {
      window.removeEventListener("keydown", handleKeyDown)
      window.removeEventListener("keyup", handleKeyUp)
      window.removeEventListener("wheel", handleWheel)
    }
  }, [])

  // Efecto para mostrar/ocultar colisiones
  useEffect(() => {
    if (!sceneRef.current) return

    if (collisionGroupRef.current) {
      collisionGroupRef.current.visible = showCollisions
    }
  }, [showCollisions])

  // Setup Three.js
  useEffect(() => {
    if (!mountRef.current) return

    // Scene
    const scene = new THREE.Scene()
    scene.background = new THREE.Color(0x87ceeb)
    scene.fog = new THREE.Fog(0x87ceeb, 20, 200)
    sceneRef.current = scene

    // Camera
    const camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 1000)
    camera.position.set(0, 15, 15)
    camera.lookAt(0, 0, 0)

    // Renderer
    const renderer = new THREE.WebGLRenderer({ antialias: true })
    renderer.setSize(window.innerWidth, window.innerHeight)
    renderer.shadowMap.enabled = true
    renderer.shadowMap.type = THREE.PCFSoftShadowMap
    mountRef.current.appendChild(renderer.domElement)
    rendererRef.current = renderer

    // Lighting simple
    const ambientLight = new THREE.AmbientLight(0xffffff, 0.6)
    scene.add(ambientLight)

    const directionalLight = new THREE.DirectionalLight(0xffffff, 0.8)
    directionalLight.position.set(10, 20, 10)
    directionalLight.castShadow = true
    directionalLight.shadow.camera.left = -30
    directionalLight.shadow.camera.right = 30
    directionalLight.shadow.camera.top = 30
    directionalLight.shadow.camera.bottom = -30
    scene.add(directionalLight)

    // Terreno
    const terrain = new THREE.Mesh(terrainData, new THREE.MeshLambertMaterial({ vertexColors: true }))
    terrain.rotation.x = -Math.PI / 2
    terrain.receiveShadow = true
    scene.add(terrain)

    // AGUA SIMPLE Y VISIBLE
    const waterGeometry = new THREE.PlaneGeometry(TERRAIN_SIZE * 1.5, TERRAIN_SIZE * 1.5)
    const waterMaterial = new THREE.MeshLambertMaterial({
      color: 0x1e90ff,
      transparent: true,
      opacity: 0.7,
    })

    const water = new THREE.Mesh(waterGeometry, waterMaterial)
    water.rotation.x = -Math.PI / 2
    water.position.y = WATER_LEVEL + 0.05 // Separado más del terreno
    water.receiveShadow = true
    scene.add(water)
    waterRef.current = water

    // Barco simple
    const boatGroup = new THREE.Group()

    // Casco principal
    const hullGeometry = new THREE.BoxGeometry(0.8, 0.3, 2)
    const hullMaterial = new THREE.MeshPhongMaterial({ color: 0x8b4513 })
    const hull = new THREE.Mesh(hullGeometry, hullMaterial)
    hull.castShadow = true
    boatGroup.add(hull)

    // Proa
    const bowGeometry = new THREE.ConeGeometry(0.4, 0.8, 4)
    const bowMaterial = new THREE.MeshPhongMaterial({ color: 0x654321 })
    const bow = new THREE.Mesh(bowGeometry, bowMaterial)
    bow.position.set(0, 0, 1.2)
    bow.rotation.x = Math.PI / 2
    bow.castShadow = true
    boatGroup.add(bow)

    // Mástil
    const mastGeometry = new THREE.CylinderGeometry(0.05, 0.05, 3)
    const mastMaterial = new THREE.MeshPhongMaterial({ color: 0x8b4513 })
    const mast = new THREE.Mesh(mastGeometry, mastMaterial)
    mast.position.set(0, 1.5, 0.3)
    mast.castShadow = true
    boatGroup.add(mast)

    // Vela
    const sailGeometry = new THREE.PlaneGeometry(1.2, 2)
    const sailMaterial = new THREE.MeshPhongMaterial({
      color: 0xf5f5dc,
      side: THREE.DoubleSide,
    })
    const sail = new THREE.Mesh(sailGeometry, sailMaterial)
    sail.position.set(0, 1.5, 0.4)
    sail.rotation.y = Math.PI / 2
    sail.castShadow = true
    boatGroup.add(sail)

    boatGroup.position.y = WATER_LEVEL + 0.3
    scene.add(boatGroup)

    // Obstáculos
    obstacles.forEach((obstacle) => {
      if (obstacle.type === "tree") {
        const treeGroup = new THREE.Group()

        // Tronco
        const trunkGeometry = new THREE.CylinderGeometry(0.1, 0.15, obstacle.height)
        const trunkMaterial = new THREE.MeshLambertMaterial({ color: 0x8b4513 })
        const trunk = new THREE.Mesh(trunkGeometry, trunkMaterial)
        trunk.position.y = obstacle.height / 2
        trunk.castShadow = true
        treeGroup.add(trunk)

        // Copa
        const leavesGeometry = new THREE.SphereGeometry(0.8, 8, 6)
        const leavesMaterial = new THREE.MeshLambertMaterial({ color: 0x228b22 })
        const leaves = new THREE.Mesh(leavesGeometry, leavesMaterial)
        leaves.position.y = obstacle.height * 0.9
        leaves.castShadow = true
        treeGroup.add(leaves)

        const terrainHeight = getTerrainHeight(obstacle.x, obstacle.z)
        treeGroup.position.set(obstacle.x, terrainHeight, obstacle.z)
        scene.add(treeGroup)
      } else {
        // Roca
        const rockGeometry = new THREE.DodecahedronGeometry(obstacle.height)
        const rockMaterial = new THREE.MeshLambertMaterial({ color: 0x696969 })
        const rock = new THREE.Mesh(rockGeometry, rockMaterial)
        rock.castShadow = true

        const terrainHeight = getTerrainHeight(obstacle.x, obstacle.z)
        rock.position.set(obstacle.x, terrainHeight + obstacle.height / 2, obstacle.z)
        scene.add(rock)
      }
    })

    // Grupo de visualización de colisiones
    const collisionGroup = new THREE.Group()
    collisionGroupRef.current = collisionGroup

    // Crear zonas de colisión del terreno - menos densas
    const collisionStep = 2 // Aumentado de 1 a 2
    for (let x = -TERRAIN_SIZE / 2; x <= TERRAIN_SIZE / 2; x += collisionStep) {
      for (let z = -TERRAIN_SIZE / 2; z <= TERRAIN_SIZE / 2; z += collisionStep) {
        const height = getTerrainHeight(x, z)
        if (height > WATER_LEVEL) {
          const collisionGeometry = new THREE.BoxGeometry(collisionStep, 0.3, collisionStep)
          const collisionMaterial = new THREE.MeshBasicMaterial({
            color: 0xff0000,
            transparent: true,
            opacity: 0.3,
          })
          const collisionMesh = new THREE.Mesh(collisionGeometry, collisionMaterial)
          collisionMesh.position.set(x, height + 0.15, z)
          collisionGroup.add(collisionMesh)
        }
      }
    }

    // Crear zonas de colisión de obstáculos
    obstacles.forEach((obstacle) => {
      const collisionGeometry = new THREE.CylinderGeometry(obstacle.radius, obstacle.radius, obstacle.height * 2, 8)
      const collisionMaterial = new THREE.MeshBasicMaterial({
        color: obstacle.type === "tree" ? 0xff4444 : 0xff6666,
        transparent: true,
        opacity: 0.3,
      })
      const collisionMesh = new THREE.Mesh(collisionGeometry, collisionMaterial)
      const terrainHeight = getTerrainHeight(obstacle.x, obstacle.z)
      collisionMesh.position.set(obstacle.x, terrainHeight + obstacle.height, obstacle.z)
      collisionGroup.add(collisionMesh)
    })

    collisionGroup.visible = showCollisions
    scene.add(collisionGroup)

    // Animation loop SIMPLE
    const clock = new THREE.Clock()
    let frameCount = 0

    const animate = () => {
      frameRef.current = requestAnimationFrame(animate)
      frameCount++

      const deltaTime = clock.getDelta()
      const elapsedTime = clock.getElapsedTime()

      // Eliminar toda esta sección:
      // ANIMACIÓN DE AGUA SIMPLE - solo cada 10 frames
      // if (frameCount % 10 === 0 && waterRef.current) {
      //   const waterPositions = waterRef.current.geometry.attributes.position
      //   if (waterPositions) {
      //     for (let i = 0; i < waterPositions.count; i++) {
      //       const x = waterPositions.getX(i)
      //       const z = waterPositions.getZ(i)
      //       const waveHeight = Math.sin(x * 0.1 + elapsedTime) * 0.05 + Math.sin(z * 0.08 + elapsedTime * 1.2) * 0.03
      //       waterPositions.setY(i, waveHeight)
      //     }
      //     waterPositions.needsUpdate = true
      //   }
      // }

      // Actualizar barco
      const boat = boatState.current

      // Rotación
      if (keys.left) {
        boat.rotationVelocity = Math.min(
          boat.rotationVelocity + BOAT_CONFIG.rotationSpeed * deltaTime * 3,
          BOAT_CONFIG.rotationSpeed,
        )
      } else if (keys.right) {
        boat.rotationVelocity = Math.max(
          boat.rotationVelocity - BOAT_CONFIG.rotationSpeed * deltaTime * 3,
          -BOAT_CONFIG.rotationSpeed,
        )
      } else {
        boat.rotationVelocity *= 0.9
      }

      boat.rotation += boat.rotationVelocity * deltaTime

      // Aceleración
      if (keys.forward) {
        boat.speed = Math.min(boat.speed + BOAT_CONFIG.acceleration * deltaTime, BOAT_CONFIG.maxSpeed)
      } else if (keys.backward) {
        boat.speed = Math.max(boat.speed - BOAT_CONFIG.acceleration * deltaTime, -BOAT_CONFIG.maxSpeed * 0.5)
      } else {
        boat.speed *= BOAT_CONFIG.deceleration
      }

      // Calcular nueva posición
      const moveDistance = boat.speed * deltaTime
      const newX = boat.x + Math.sin(boat.rotation) * moveDistance
      const newZ = boat.z + Math.cos(boat.rotation) * moveDistance

      // Verificar colisión
      if (!checkCollision(newX, newZ)) {
        boat.x = newX
        boat.z = newZ
      } else {
        // Rebote
        boat.speed *= -BOAT_CONFIG.collisionPushback
      }

      // Actualizar posición y rotación del barco
      boatGroup.position.x = boat.x
      boatGroup.position.z = boat.z
      boatGroup.rotation.y = boat.rotation

      // Efectos simples del barco
      boatGroup.position.y = WATER_LEVEL + 0.35 + Math.sin(elapsedTime * 2) * 0.02

      // Seguir al barco con la cámara
      const cam = cameraState.current
      camera.position.x = boat.x - Math.sin(boat.rotation) * cam.distance
      camera.position.z = boat.z - Math.cos(boat.rotation) * cam.distance
      camera.position.y = cam.height
      camera.lookAt(boat.x, 0, boat.z)

      renderer.render(scene, camera)
    }

    animate()

    // Handle resize
    const handleResize = () => {
      camera.aspect = window.innerWidth / window.innerHeight
      camera.updateProjectionMatrix()
      renderer.setSize(window.innerWidth, window.innerHeight)
    }

    window.addEventListener("resize", handleResize)

    // Cleanup
    return () => {
      window.removeEventListener("resize", handleResize)
      cancelAnimationFrame(frameRef.current)
      if (mountRef.current && renderer.domElement) {
        mountRef.current.removeChild(renderer.domElement)
      }
      renderer.dispose()
    }
  }, [terrainData, obstacles, checkCollision, getTerrainHeight, keys])

  return (
    <div className="relative w-full h-screen">
      <div ref={mountRef} className="w-full h-full" />

      {/* Panel de información simplificado */}
      <div className="absolute top-4 left-4 bg-black/80 text-white p-4 rounded-lg backdrop-blur-sm">
        <h3 className="text-lg font-bold mb-2 text-blue-300">🚤 Simulador Simple</h3>
        <div className="space-y-1 text-sm">
          <p>↑ W - Adelante</p>
          <p>↓ S - Atrás</p>
          <p>← A - Girar izquierda</p>
          <p>→ D - Girar derecha</p>
          <p className="mt-2 text-blue-300">🖱️ Rueda del mouse - Zoom</p>
        </div>
        <div className="mt-3 pt-3 border-t border-white/30">
          <p className="text-xs">⚡ Velocidad: {Math.abs(boatState.current.speed).toFixed(1)} nudos</p>
          <p className="text-xs">🔍 Zoom: {(100 - cameraState.current.distance).toFixed(0)}%</p>
          <p className="text-xs text-yellow-400">⚠️ No puedes navegar en tierra</p>
        </div>
        <div className="mt-2 pt-2 border-t border-white/30">
          <p className="text-xs text-green-300">✅ Versión optimizada</p>
          <p className="text-xs text-green-300">🌊 Agua simple y visible</p>
        </div>
      </div>

      {/* Botón de colisiones */}
      <button
        onClick={() => setShowCollisions(!showCollisions)}
        className="absolute top-4 right-4 bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-lg transition-colors shadow-lg"
      >
        {showCollisions ? "🔴 Ocultar" : "🟢 Mostrar"} Colisiones
      </button>

      {/* Panel de rendimiento */}
      <div className="absolute bottom-4 right-4 bg-green-900/80 text-white p-3 rounded-lg backdrop-blur-sm">
        <h4 className="text-sm font-bold mb-1 text-green-300">⚡ Optimizaciones</h4>
        <div className="space-y-1 text-xs">
          <p>• Agua simple y visible</p>
          <p>• Menos obstáculos (45 → 30)</p>
          <p>• Animación cada 10 frames</p>
          <p>• Sin efectos complejos</p>
          <p>• Colisiones optimizadas</p>
        </div>
      </div>
    </div>
  )
}

export default SimpleTerrainMap
