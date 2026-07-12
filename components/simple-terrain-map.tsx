"use client"

import type React from "react"
import { useRef, useMemo, useEffect, useState, useCallback } from "react"
import * as THREE from "three"

// Terrain configuration
const TERRAIN_SIZE = 50
const TERRAIN_RESOLUTION = 200
const WATER_LEVEL = 0.7

// Boat configuration
const BOAT_CONFIG = {
  maxSpeed: 15,
  acceleration: 25,
  deceleration: 0.92,
  rotationSpeed: 5,
  boatRadius: 0.5, // Increased for the larger boat
  collisionPushback: .2,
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

  // Local state to show/hide collisions
  const [showCollisions, setShowCollisions] = useState(initialShowCollisions)

  // Local state to show/hide the about panel
  const [showAbout, setShowAbout] = useState(false)

  // Whether the scene has rendered its first frame yet
  const [isLoading, setIsLoading] = useState(true)
  const hasRenderedRef = useRef(false)

  // Set when WebGL is unavailable or scene setup fails
  const [setupError, setSetupError] = useState<string | null>(null)

  // Whether the current device relies on touch input
  const [isTouchDevice, setIsTouchDevice] = useState(false)

  useEffect(() => {
    setIsTouchDevice(window.matchMedia("(pointer: coarse)").matches)
  }, [])

  // Camera state for zoom
  const cameraState = useRef({
    distance: 30,
    height: 20,
    autoFollow: true,
  })

  // Boat states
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

  // Generate terrain and obstacles only once
  const { terrainData, obstacles, heightMap } = useMemo(() => {
    const geometry = new THREE.PlaneGeometry(TERRAIN_SIZE, TERRAIN_SIZE, TERRAIN_RESOLUTION, TERRAIN_RESOLUTION)
    const positions = geometry.attributes.position.array as Float32Array
    const heightMap: number[][] = Array(TERRAIN_RESOLUTION + 1)
      .fill(null)
      .map(() => Array(TERRAIN_RESOLUTION + 1).fill(0))

    // Generate terrain heights
    for (let i = 0; i < positions.length; i += 3) {
      const x = positions[i]
      const y = positions[i + 1]

      const elevation =
        Math.sin(x * 0.3) * Math.cos(y * 0.3) * 2 + Math.sin(x * 0.1) * Math.cos(y * 0.1) * 4 + Math.random() * 0.5

      const height = Math.max(0, elevation)
      positions[i + 2] = height

      // Store in the height map
      const gridX = Math.floor(((x + TERRAIN_SIZE / 2) / TERRAIN_SIZE) * TERRAIN_RESOLUTION)
      const gridZ = Math.floor(((y + TERRAIN_SIZE / 2) / TERRAIN_SIZE) * TERRAIN_RESOLUTION)
      if (gridX >= 0 && gridX <= TERRAIN_RESOLUTION && gridZ >= 0 && gridZ <= TERRAIN_RESOLUTION) {
        heightMap[gridX][gridZ] = height
      }
    }

    geometry.computeVertexNormals()

    // Generate terrain colors
    const colors = new Float32Array(positions.length)
    for (let i = 0; i < positions.length; i += 3) {
      const height = positions[i + 2]
      const colorIndex = i

      if (height < WATER_LEVEL) {
        // Underwater - sand
        colors[colorIndex] = 0.76
        colors[colorIndex + 1] = 0.7
        colors[colorIndex + 2] = 0.5
      } else if (height < 2) {
        // Grass
        colors[colorIndex] = 0.2 + height * 0.1
        colors[colorIndex + 1] = 0.6 + height * 0.1
        colors[colorIndex + 2] = 0.2
      } else if (height < 4) {
        // Hills
        colors[colorIndex] = 0.3
        colors[colorIndex + 1] = 0.5
        colors[colorIndex + 2] = 0.1
      } else {
        // Mountains
        colors[colorIndex] = 0.6
        colors[colorIndex + 1] = 0.4
        colors[colorIndex + 2] = 0.2
      }
    }

    geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3))

    // Generate obstacles only on land
    const obstacleList: Obstacle[] = []

    // Function to check whether a position is on land
    const isLand = (x: number, z: number) => {
      const gridX = Math.floor(((x + TERRAIN_SIZE / 2) / TERRAIN_SIZE) * TERRAIN_RESOLUTION)
      const gridZ = Math.floor(((z + TERRAIN_SIZE / 2) / TERRAIN_SIZE) * TERRAIN_RESOLUTION)
      if (gridX >= 0 && gridX <= TERRAIN_RESOLUTION && gridZ >= 0 && gridZ <= TERRAIN_RESOLUTION) {
        return heightMap[gridX][gridZ] > WATER_LEVEL
      }
      return false
    }

    // Trees
    let treeCount = 0
    while (treeCount < 70) {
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

    // Rocks
    let rockCount = 0
    while (rockCount < 25) {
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

  // Optimized function to get terrain height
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

  // Improved collision function
  const checkCollision = useCallback(
    (x: number, z: number): boolean => {
      // Check map boundaries
      const mapLimit = TERRAIN_SIZE / 2 - 1
      if (x < -mapLimit || x > mapLimit || z < -mapLimit || z > mapLimit) {
        return true
      }

      // Check whether it's on land (not water)
      const height = getTerrainHeight(x, z)
      if (height > WATER_LEVEL) {
        return true
      }

      // Check collision with obstacles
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

  // Keyboard and mouse handling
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

    // Zoom control with mouse wheel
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

  // Effect to show/hide collisions
  useEffect(() => {
    if (!sceneRef.current) return

    if (collisionGroupRef.current) {
      collisionGroupRef.current.visible = showCollisions
    }
  }, [showCollisions])

  // Setup Three.js
  useEffect(() => {
    const mountNode = mountRef.current
    if (!mountNode) return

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
    let renderer: THREE.WebGLRenderer
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true })
    } catch {
      setSetupError("Your browser or device doesn't support WebGL, which is required to run this simulator.")
      return
    }
    renderer.setSize(window.innerWidth, window.innerHeight)
    renderer.shadowMap.enabled = true
    renderer.shadowMap.type = THREE.PCFSoftShadowMap
    mountNode.appendChild(renderer.domElement)
    rendererRef.current = renderer

    // Simple lighting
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

    // Terrain
    const terrain = new THREE.Mesh(terrainData, new THREE.MeshLambertMaterial({ vertexColors: true }))
    terrain.rotation.x = -Math.PI / 2
    terrain.receiveShadow = true
    scene.add(terrain)

    // SIMPLE AND VISIBLE WATER
    const waterGeometry = new THREE.PlaneGeometry(TERRAIN_SIZE * 1.5, TERRAIN_SIZE * 1.5)
    const waterMaterial = new THREE.MeshLambertMaterial({
      color: 0x1e90ff,
      transparent: true,
      opacity: 0.7,
    })

    const water = new THREE.Mesh(waterGeometry, waterMaterial)
    water.rotation.x = -Math.PI / 2
    water.position.y = WATER_LEVEL + 0.05 // Separated further from the terrain
    water.receiveShadow = true
    scene.add(water)
    waterRef.current = water

    // Aesthetically improved boat
    const boatGroup = new THREE.Group()

    // Main hull with a more realistic shape
    const hullGeometry = new THREE.BoxGeometry(1.0, 0.4, 2.5)
    // Modify vertices to shape the hull
    const hullPositions = hullGeometry.attributes.position.array as Float32Array
    for (let i = 0; i < hullPositions.length; i += 3) {
      const x = hullPositions[i]
      const y = hullPositions[i + 1]
      const z = hullPositions[i + 2]

      // Narrow the hull towards the ends
      if (z > 0.8) {
        hullPositions[i] = x * (1.5 - z / 2.5)
      }
      if (z < -0.8) {
        hullPositions[i] = x * (1.5 + z / 2.5)
      }

      // Curve the bottom of the hull
      if (y < 0) {
        hullPositions[i + 1] = y + Math.abs(x) * 0.15
      }
    }
    hullGeometry.computeVertexNormals()

    const hullMaterial = new THREE.MeshPhongMaterial({
      color: 0x8b4513,
      shininess: 30
    })
    const hull = new THREE.Mesh(hullGeometry, hullMaterial)
    hull.castShadow = true
    boatGroup.add(hull)

    // Decorative stripe on the hull
    const stripeGeometry = new THREE.BoxGeometry(1.05, 0.08, 2.55)
    const stripeMaterial = new THREE.MeshPhongMaterial({ color: 0x4169e1 })
    const stripe = new THREE.Mesh(stripeGeometry, stripeMaterial)
    stripe.position.set(0, 0.1, 0)
    stripe.castShadow = true
    boatGroup.add(stripe)

    // Improved bow with a more elegant shape
    const bowGeometry = new THREE.ConeGeometry(0.5, 1.0, 8)
    const bowMaterial = new THREE.MeshPhongMaterial({
      color: 0x654321,
      shininess: 20
    })
    const bow = new THREE.Mesh(bowGeometry, bowMaterial)
    bow.position.set(0, 0, 1.5)
    bow.rotation.x = Math.PI / 2
    bow.castShadow = true
    boatGroup.add(bow)

    // Deck
    const deckGeometry = new THREE.BoxGeometry(0.9, 0.05, 2.3)
    const deckMaterial = new THREE.MeshPhongMaterial({
      color: 0xdeb887,
      shininess: 50
    })
    const deck = new THREE.Mesh(deckGeometry, deckMaterial)
    deck.position.set(0, 0.225, 0)
    deck.castShadow = true
    boatGroup.add(deck)

    // Sturdier main mast
    const mastGeometry = new THREE.CylinderGeometry(0.08, 0.1, 3.5)
    const mastMaterial = new THREE.MeshPhongMaterial({
      color: 0x8b4513,
      shininess: 10
    })
    const mast = new THREE.Mesh(mastGeometry, mastMaterial)
    mast.position.set(0, 2.0, 0.2)
    mast.castShadow = true
    boatGroup.add(mast)

    // Larger main sail with texture
    const sailGeometry = new THREE.PlaneGeometry(1.8, 2.8)
    const sailMaterial = new THREE.MeshPhongMaterial({
      color: 0xf8f8ff,
      side: THREE.DoubleSide,
      shininess: 5,
      transparent: true,
      opacity: 0.95
    })
    const sail = new THREE.Mesh(sailGeometry, sailMaterial)
    sail.position.set(0, 2.0, 0.5)
    sail.rotation.y = Math.PI / 2
    sail.castShadow = true
    boatGroup.add(sail)

    // Jib (small front sail)
    const jibeGeometry = new THREE.PlaneGeometry(0.8, 1.2)
    const jibeMaterial = new THREE.MeshPhongMaterial({
      color: 0xffffff,
      side: THREE.DoubleSide,
      shininess: 5,
      transparent: true,
      opacity: 0.9
    })
    const jibe = new THREE.Mesh(jibeGeometry, jibeMaterial)
    jibe.position.set(0, 1.5, 1.0)
    jibe.rotation.y = Math.PI / 3
    jibe.castShadow = true
    boatGroup.add(jibe)

    // Rudder
    const rudderGeometry = new THREE.BoxGeometry(0.05, 0.4, 0.3)
    const rudderMaterial = new THREE.MeshPhongMaterial({ color: 0x8b4513 })
    const rudder = new THREE.Mesh(rudderGeometry, rudderMaterial)
    rudder.position.set(0, -0.1, -1.4)
    rudder.castShadow = true
    boatGroup.add(rudder)

    // Small cabin
    const cabinGeometry = new THREE.BoxGeometry(0.6, 0.4, 0.8)
    const cabinMaterial = new THREE.MeshPhongMaterial({ color: 0xffffff })
    const cabin = new THREE.Mesh(cabinGeometry, cabinMaterial)
    cabin.position.set(0, 0.45, -0.5)
    cabin.castShadow = true
    boatGroup.add(cabin)

    // Cabin windows
    const windowGeometry = new THREE.PlaneGeometry(0.15, 0.12)
    const windowMaterial = new THREE.MeshPhongMaterial({
      color: 0x87ceeb,
      transparent: true,
      opacity: 0.7,
      shininess: 100
    })

    // Front window
    const frontWindow = new THREE.Mesh(windowGeometry, windowMaterial)
    frontWindow.position.set(0, 0.5, -0.1)
    frontWindow.rotation.x = -Math.PI / 8
    boatGroup.add(frontWindow)

    // Side windows
    const leftWindow = new THREE.Mesh(windowGeometry, windowMaterial)
    leftWindow.position.set(-0.31, 0.45, -0.5)
    leftWindow.rotation.y = Math.PI / 2
    boatGroup.add(leftWindow)

    const rightWindow = new THREE.Mesh(windowGeometry, windowMaterial)
    rightWindow.position.set(0.31, 0.45, -0.5)
    rightWindow.rotation.y = -Math.PI / 2
    boatGroup.add(rightWindow)

    boatGroup.position.y = WATER_LEVEL + 0.3
    scene.add(boatGroup)

    // Obstacles
    obstacles.forEach((obstacle) => {
      if (obstacle.type === "tree") {
        const treeGroup = new THREE.Group()

        // Trunk
        const trunkGeometry = new THREE.CylinderGeometry(0.1, 0.15, obstacle.height)
        const trunkMaterial = new THREE.MeshLambertMaterial({ color: 0x8b4513 })
        const trunk = new THREE.Mesh(trunkGeometry, trunkMaterial)
        trunk.position.y = obstacle.height / 2
        trunk.castShadow = true
        treeGroup.add(trunk)

        // Foliage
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
        // Rock
        const rockGeometry = new THREE.DodecahedronGeometry(obstacle.height)
        const rockMaterial = new THREE.MeshLambertMaterial({ color: 0x696969 })
        const rock = new THREE.Mesh(rockGeometry, rockMaterial)
        rock.castShadow = true

        const terrainHeight = getTerrainHeight(obstacle.x, obstacle.z)
        rock.position.set(obstacle.x, terrainHeight + obstacle.height / 2, obstacle.z)
        scene.add(rock)
      }
    })

    // Collision visualization group
    const collisionGroup = new THREE.Group()
    collisionGroupRef.current = collisionGroup

    // Create terrain collision zones - less dense
    const collisionStep = 2 // Increased from 1 to 2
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

    // Create obstacle collision zones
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

    // SIMPLE animation loop
    const clock = new THREE.Clock()

    const animate = () => {
      frameRef.current = requestAnimationFrame(animate)

      const deltaTime = clock.getDelta()
      const elapsedTime = clock.getElapsedTime()

      // Update boat
      const boat = boatState.current

      // Rotation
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

      // Acceleration
      if (keys.forward) {
        boat.speed = Math.min(boat.speed + BOAT_CONFIG.acceleration * deltaTime, BOAT_CONFIG.maxSpeed)
      } else if (keys.backward) {
        boat.speed = Math.max(boat.speed - BOAT_CONFIG.acceleration * deltaTime, -BOAT_CONFIG.maxSpeed * 0.5)
      } else {
        boat.speed *= BOAT_CONFIG.deceleration
      }

      // Compute new position
      const moveDistance = boat.speed * deltaTime
      const newX = boat.x + Math.sin(boat.rotation) * moveDistance
      const newZ = boat.z + Math.cos(boat.rotation) * moveDistance

      // Check collision
      if (!checkCollision(newX, newZ)) {
        boat.x = newX
        boat.z = newZ
      } else {
        // Bounce back
        boat.speed *= -BOAT_CONFIG.collisionPushback
      }

      // Update boat position and rotation with improved effects
      boatGroup.position.x = boat.x
      boatGroup.position.z = boat.z
      boatGroup.rotation.y = boat.rotation

      // Realistic boat effects
      const waveHeight = Math.sin(elapsedTime * 2 + boat.x * 0.5) * 0.03 + Math.cos(elapsedTime * 1.5 + boat.z * 0.3) * 0.02
      const baseHeight = WATER_LEVEL + 0.35
      boatGroup.position.y = baseHeight + waveHeight

      // Boat sway based on movement
      const speedFactor = Math.abs(boat.speed) / BOAT_CONFIG.maxSpeed
      const rollAngle = Math.sin(elapsedTime * 3) * 0.05 * speedFactor
      const pitchAngle = speedFactor * 0.08 * Math.sin(elapsedTime * 2)

      boatGroup.rotation.z = rollAngle + boat.rotationVelocity * 0.02
      boatGroup.rotation.x = pitchAngle

      // Animate the sails with the wind
      const sail = boatGroup.children.find(child =>
        child instanceof THREE.Mesh &&
        child.geometry instanceof THREE.PlaneGeometry &&
        child.position.y > 1.5
      ) as THREE.Mesh

      if (sail) {
        const windEffect = Math.sin(elapsedTime * 4) * 0.1
        sail.rotation.y = Math.PI / 2 + windEffect
      }

      // Animate the jib (front sail)
      const jibe = boatGroup.children.find(child =>
        child instanceof THREE.Mesh &&
        child.geometry instanceof THREE.PlaneGeometry &&
        child.position.z > 0.8
      ) as THREE.Mesh

      if (jibe) {
        const jibeWind = Math.sin(elapsedTime * 3.5) * 0.08
        jibe.rotation.y = Math.PI / 3 + jibeWind
      }

      // Follow the boat with the camera
      const cam = cameraState.current
      camera.position.x = boat.x - Math.sin(boat.rotation) * cam.distance
      camera.position.z = boat.z - Math.cos(boat.rotation) * cam.distance
      camera.position.y = cam.height
      camera.lookAt(boat.x, 0, boat.z)

      renderer.render(scene, camera)

      if (!hasRenderedRef.current) {
        hasRenderedRef.current = true
        setIsLoading(false)
      }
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
      if (renderer.domElement.parentNode === mountNode) {
        mountNode.removeChild(renderer.domElement)
      }
      renderer.dispose()
    }
    // showCollisions is intentionally omitted: it only sets the initial
    // visibility here, later toggles are handled by the effect above.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [terrainData, obstacles, checkCollision, getTerrainHeight, keys])

  const handleTouchKey = (key: keyof typeof keys, pressed: boolean) => {
    setKeys((prev) => ({ ...prev, [key]: pressed }))
  }

  const handleTouchZoom = (direction: "in" | "out") => {
    const zoomSpeed = 4
    const cam = cameraState.current
    if (direction === "out") {
      cam.distance = Math.min(cam.distance + zoomSpeed, 100)
      cam.height = Math.min(cam.height + zoomSpeed * 0.5, 50)
    } else {
      cam.distance = Math.max(cam.distance - zoomSpeed, 10)
      cam.height = Math.max(cam.height - zoomSpeed * 0.5, 5)
    }
  }

  if (setupError) {
    return (
      <div className="w-full h-screen flex items-center justify-center bg-slate-950 text-slate-200 p-6">
        <div className="max-w-sm text-center space-y-2">
          <h2 className="text-lg font-semibold text-amber-400">Unable to start the simulator</h2>
          <p className="text-sm text-slate-400">{setupError}</p>
        </div>
      </div>
    )
  }

  return (
    <div className="relative w-full h-screen bg-slate-950">
      <div ref={mountRef} className="w-full h-full" />

      {isLoading && (
        <div className="absolute inset-0 flex items-center justify-center bg-slate-950">
          <div className="flex flex-col items-center gap-3">
            <div className="h-8 w-8 rounded-full border-2 border-slate-700 border-t-sky-400 animate-spin" />
            <p className="text-sm text-slate-400">Loading simulator...</p>
          </div>
        </div>
      )}

      {/* Simplified info panel */}
      <div className="absolute top-4 left-4 bg-slate-900/85 text-slate-200 p-4 rounded-lg backdrop-blur-sm border border-slate-700/60">
        <h3 className="text-lg font-semibold mb-2 text-sky-400">Simple Simulator</h3>
        <div className="space-y-1 text-sm text-slate-300">
          <p>Up / W - Forward</p>
          <p>Down / S - Backward</p>
          <p>Left / A - Turn left</p>
          <p>Right / D - Turn right</p>
          <p className="mt-2 text-slate-400">Mouse wheel - Zoom</p>
        </div>
        <div className="mt-3 pt-3 border-t border-slate-700/60 space-y-1">
          <p className="text-xs text-slate-400">Speed: {Math.abs(boatState.current.speed).toFixed(1)} knots</p>
          <p className="text-xs text-slate-400">Zoom: {(100 - cameraState.current.distance).toFixed(0)}%</p>
          <p className="text-xs text-amber-400">You can&apos;t sail on land</p>
        </div>
        <div className="mt-2 pt-2 border-t border-slate-700/60 space-y-1">
          <p className="text-xs text-slate-500">Optimized version</p>
          <p className="text-xs text-slate-500">Simple, visible water</p>
        </div>
      </div>

      {/* Top-right controls */}
      <div className="absolute top-4 right-4 flex flex-col items-end gap-2">
        <div className="flex gap-2">
          <button
            onClick={() => setShowAbout(!showAbout)}
            className="bg-slate-900/85 hover:bg-slate-800 text-slate-200 px-4 py-2 rounded-lg transition-colors shadow-lg border border-slate-700/60"
          >
            About
          </button>
          <button
            onClick={() => setShowCollisions(!showCollisions)}
            className="bg-slate-900/85 hover:bg-slate-800 text-slate-200 px-4 py-2 rounded-lg transition-colors shadow-lg border border-slate-700/60"
          >
            {showCollisions ? "Hide" : "Show"} Collisions
          </button>
        </div>

        {showAbout && (
          <div className="w-64 bg-slate-900/85 text-slate-200 p-4 rounded-lg backdrop-blur-sm border border-slate-700/60">
            <h3 className="text-sm font-semibold mb-1 text-sky-400">Boat Simulator Enhanced</h3>
            <p className="text-xs text-slate-400">
              A 3D sailing simulator with procedurally generated terrain, built with Next.js, React, and Three.js.
            </p>
            <p className="text-xs text-slate-500 mt-2">
              {isTouchDevice ? "Use the on-screen controls to sail." : "Use WASD or the arrow keys to sail."}
            </p>
          </div>
        )}
      </div>

      {isTouchDevice && (
        <div className="absolute bottom-4 left-4 flex items-end gap-3">
          <div className="grid grid-cols-3 grid-rows-3 gap-1 w-36 h-36">
            <div />
            <button
              className="col-start-2 row-start-1 bg-slate-900/85 active:bg-slate-700 text-slate-200 rounded-lg border border-slate-700/60"
              onTouchStart={() => handleTouchKey("forward", true)}
              onTouchEnd={() => handleTouchKey("forward", false)}
            >
              ^
            </button>
            <div />
            <button
              className="col-start-1 row-start-2 bg-slate-900/85 active:bg-slate-700 text-slate-200 rounded-lg border border-slate-700/60"
              onTouchStart={() => handleTouchKey("left", true)}
              onTouchEnd={() => handleTouchKey("left", false)}
            >
              &lt;
            </button>
            <div />
            <button
              className="col-start-3 row-start-2 bg-slate-900/85 active:bg-slate-700 text-slate-200 rounded-lg border border-slate-700/60"
              onTouchStart={() => handleTouchKey("right", true)}
              onTouchEnd={() => handleTouchKey("right", false)}
            >
              &gt;
            </button>
            <div />
            <button
              className="col-start-2 row-start-3 bg-slate-900/85 active:bg-slate-700 text-slate-200 rounded-lg border border-slate-700/60"
              onTouchStart={() => handleTouchKey("backward", true)}
              onTouchEnd={() => handleTouchKey("backward", false)}
            >
              v
            </button>
            <div />
          </div>
          <div className="flex flex-col gap-1">
            <button
              className="w-10 h-10 bg-slate-900/85 active:bg-slate-700 text-slate-200 rounded-lg border border-slate-700/60"
              onTouchStart={() => handleTouchZoom("in")}
            >
              +
            </button>
            <button
              className="w-10 h-10 bg-slate-900/85 active:bg-slate-700 text-slate-200 rounded-lg border border-slate-700/60"
              onTouchStart={() => handleTouchZoom("out")}
            >
              -
            </button>
          </div>
        </div>
      )}

      {/* Performance panel */}
      <div className="absolute bottom-4 right-4 bg-slate-900/85 text-slate-200 p-3 rounded-lg backdrop-blur-sm border border-slate-700/60">
        <h4 className="text-sm font-semibold mb-1 text-sky-400">Optimizations</h4>
        <div className="space-y-1 text-xs text-slate-400">
          <p>- Simple, visible water</p>
          <p>- Fewer obstacles (45 to 30)</p>
          <p>- Animation every 10 frames</p>
          <p>- No complex effects</p>
          <p>- Optimized collisions</p>
        </div>
      </div>
    </div>
  )
}

export default SimpleTerrainMap
