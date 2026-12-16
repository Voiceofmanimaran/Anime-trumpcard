import { useEffect, useRef } from 'react'

function seededRandom(seed) {
  let state = seed >>> 0
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0
    return state / 0x100000000
  }
}

function drawFourPointStar(ctx, x, y, radius, color, alpha) {
  ctx.save()
  ctx.globalAlpha = alpha
  const glow = ctx.createRadialGradient(x, y, 0, x, y, radius * 2.4)
  glow.addColorStop(0, color)
  glow.addColorStop(0.45, color.replace(/[\d.]+\)$/, `${(alpha * 0.45).toFixed(2)})`))
  glow.addColorStop(1, 'rgba(0,0,0,0)')
  ctx.fillStyle = glow
  ctx.beginPath()
  ctx.arc(x, y, radius * 2.4, 0, Math.PI * 2)
  ctx.fill()

  ctx.strokeStyle = color
  ctx.lineWidth = 1.15
  ctx.beginPath()
  ctx.moveTo(x - radius * 2.1, y)
  ctx.lineTo(x + radius * 2.1, y)
  ctx.moveTo(x, y - radius * 2.1)
  ctx.lineTo(x, y + radius * 2.1)
  ctx.stroke()
  ctx.restore()
}

function renderNebulaLayer(width, height) {
  const offscreen = document.createElement('canvas')
  offscreen.width = Math.max(1, Math.floor(width))
  offscreen.height = Math.max(1, Math.floor(height))
  const ctx = offscreen.getContext('2d')
  if (!ctx) return offscreen

  const bg = ctx.createLinearGradient(0, 0, width * 0.85, height)
  bg.addColorStop(0, '#02030c')
  bg.addColorStop(0.45, '#07061e')
  bg.addColorStop(1, '#03081a')
  ctx.fillStyle = bg
  ctx.fillRect(0, 0, width, height)

  ctx.save()
  ctx.globalCompositeOperation = 'screen'

  const clouds = [
    { x: 0.16, y: 0.14, rx: 0.42, ry: 0.28, rot: -0.35, inner: 'rgba(182, 52, 255, 0.36)', mid: 'rgba(128, 42, 214, 0.16)' },
    { x: 0.84, y: 0.18, rx: 0.44, ry: 0.30, rot: 0.4, inner: 'rgba(34, 198, 255, 0.32)', mid: 'rgba(20, 128, 224, 0.14)' },
    { x: 0.48, y: 0.48, rx: 0.56, ry: 0.22, rot: -0.48, inner: 'rgba(224, 64, 168, 0.22)', mid: 'rgba(116, 62, 224, 0.12)' },
    { x: 0.72, y: 0.78, rx: 0.46, ry: 0.28, rot: 0.22, inner: 'rgba(244, 72, 148, 0.24)', mid: 'rgba(92, 58, 208, 0.11)' },
    { x: 0.24, y: 0.78, rx: 0.38, ry: 0.26, rot: -0.2, inner: 'rgba(42, 168, 245, 0.22)', mid: 'rgba(54, 92, 220, 0.10)' },
    { x: 0.54, y: 0.36, rx: 0.24, ry: 0.16, rot: -0.45, inner: 'rgba(255, 178, 86, 0.16)', mid: 'rgba(235, 92, 142, 0.08)' },
  ]

  for (const cloud of clouds) {
    ctx.save()
    ctx.translate(width * cloud.x, height * cloud.y)
    ctx.rotate(cloud.rot)
    ctx.scale(1, cloud.ry / cloud.rx)
    const radius = Math.max(width, height) * cloud.rx
    const grad = ctx.createRadialGradient(0, 0, radius * 0.05, 0, 0, radius)
    grad.addColorStop(0, cloud.inner)
    grad.addColorStop(0.45, cloud.mid)
    grad.addColorStop(1, 'rgba(0, 0, 0, 0)')
    ctx.fillStyle = grad
    ctx.beginPath()
    ctx.arc(0, 0, radius, 0, Math.PI * 2)
    ctx.fill()
    ctx.restore()
  }

  // Milky Way cosmic filament wisps along the diagonal
  const rand = seededRandom(20261216)
  for (let i = 0; i < 34; i += 1) {
    const t = i / 33
    const cx = width * (0.08 + t * 0.86 + (rand() - 0.5) * 0.14)
    const cy = height * (0.12 + t * 0.76 + (rand() - 0.5) * 0.14)
    const r = Math.max(width, height) * (0.06 + rand() * 0.11)
    const hueRoll = rand()
    const color = hueRoll < 0.36
      ? 'rgba(186, 86, 255, 0.075)'
      : hueRoll < 0.72
        ? 'rgba(64, 212, 255, 0.065)'
        : 'rgba(255, 138, 198, 0.06)'
    const puff = ctx.createRadialGradient(cx, cy, 0, cx, cy, r)
    puff.addColorStop(0, color)
    puff.addColorStop(1, 'rgba(0,0,0,0)')
    ctx.fillStyle = puff
    ctx.beginPath()
    ctx.arc(cx, cy, r, 0, Math.PI * 2)
    ctx.fill()
  }

  // Distant ringed planet silhouette glow in upper-right space
  const planetX = width * 0.86
  const planetY = height * 0.2
  const planetR = Math.min(width, height) * 0.085
  const planetGlow = ctx.createRadialGradient(
    planetX - planetR * 0.32,
    planetY - planetR * 0.32,
    planetR * 0.1,
    planetX,
    planetY,
    planetR * 1.35,
  )
  planetGlow.addColorStop(0, 'rgba(126, 232, 255, 0.36)')
  planetGlow.addColorStop(0.55, 'rgba(110, 68, 216, 0.2)')
  planetGlow.addColorStop(1, 'rgba(0, 0, 0, 0)')
  ctx.fillStyle = planetGlow
  ctx.beginPath()
  ctx.arc(planetX, planetY, planetR, 0, Math.PI * 2)
  ctx.fill()

  ctx.save()
  ctx.translate(planetX, planetY)
  ctx.rotate(-0.34)
  ctx.strokeStyle = 'rgba(148, 226, 255, 0.22)'
  ctx.lineWidth = 2.2
  ctx.beginPath()
  ctx.ellipse(0, 0, planetR * 1.85, planetR * 0.42, 0, 0, Math.PI * 2)
  ctx.stroke()
  ctx.strokeStyle = 'rgba(202, 148, 255, 0.16)'
  ctx.lineWidth = 1
  ctx.beginPath()
  ctx.ellipse(0, 0, planetR * 2.25, planetR * 0.52, 0, 0, Math.PI * 2)
  ctx.stroke()
  ctx.restore()

  ctx.restore()
  return offscreen
}

export function SpaceNebulaBackdrop({ theme = 'dark', reducedMotion = false }) {
  const canvasRef = useRef(null)

  useEffect(() => {
    if (theme === 'light') return undefined
    const canvas = canvasRef.current
    if (!canvas) return undefined
    const ctx = canvas.getContext('2d')
    if (!ctx) return undefined

    let width = window.innerWidth
    let height = window.innerHeight
    let dpr = Math.min(window.devicePixelRatio || 1, 2)
    let nebulaLayer = null
    let stars = []
    let heroStars = []
    let meteors = []
    let nextMeteorAt = 1800
    let rafId = 0

    const initScene = () => {
      width = window.innerWidth
      height = window.innerHeight
      dpr = Math.min(window.devicePixelRatio || 1, 2)
      canvas.width = Math.max(1, Math.floor(width * dpr))
      canvas.height = Math.max(1, Math.floor(height * dpr))
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      nebulaLayer = renderNebulaLayer(width, height)

      const rand = seededRandom(Math.floor(width * 13 + height * 7))
      const starColors = [
        'rgba(255, 255, 255, 1)',
        'rgba(182, 238, 255, 1)',
        'rgba(232, 206, 255, 1)',
        'rgba(255, 224, 166, 1)',
      ]
      stars = Array.from({ length: 210 }, () => ({
        x: rand() * width,
        y: rand() * height,
        radius: 0.45 + rand() * 1.45,
        color: starColors[Math.floor(rand() * starColors.length)],
        baseAlpha: 0.25 + rand() * 0.65,
        speed: 0.001 + rand() * 0.0028,
        phase: rand() * Math.PI * 2,
      }))
      heroStars = Array.from({ length: 14 }, () => ({
        x: rand() * width,
        y: rand() * height,
        radius: 3.6 + rand() * 3.8,
        color: rand() > 0.45 ? 'rgba(188, 240, 255, 0.95)' : 'rgba(255, 222, 164, 0.95)',
        speed: 0.0014 + rand() * 0.002,
        phase: rand() * Math.PI * 2,
      }))
    }

    initScene()

    const renderFrame = (time) => {
      ctx.clearRect(0, 0, width, height)
      if (nebulaLayer) {
        ctx.drawImage(nebulaLayer, 0, 0, width, height)
      }

      for (const star of stars) {
        const pulse = reducedMotion ? 1 : (0.55 + 0.45 * Math.sin(time * star.speed + star.phase))
        ctx.globalAlpha = star.baseAlpha * pulse
        ctx.fillStyle = star.color
        ctx.beginPath()
        ctx.arc(star.x, star.y, star.radius, 0, Math.PI * 2)
        ctx.fill()
      }

      for (const star of heroStars) {
        const pulse = reducedMotion ? 0.85 : (0.48 + 0.52 * Math.sin(time * star.speed + star.phase))
        drawFourPointStar(ctx, star.x, star.y, star.radius, star.color, pulse)
      }
      ctx.globalAlpha = 1

      if (!reducedMotion) {
        if (time >= nextMeteorAt) {
          meteors.push({
            x: width * (0.2 + Math.random() * 0.75),
            y: height * (0.04 + Math.random() * 0.35),
            vx: -7.5 - Math.random() * 4.5,
            vy: 3.4 + Math.random() * 2.4,
            length: 85 + Math.random() * 65,
            life: 0,
            maxLife: 48,
          })
          nextMeteorAt = time + 2600 + Math.random() * 3800
        }

        meteors = meteors.filter((meteor) => {
          meteor.x += meteor.vx
          meteor.y += meteor.vy
          meteor.life += 1
          const progress = meteor.life / meteor.maxLife
          const alpha = Math.sin(progress * Math.PI)
          const norm = Math.hypot(meteor.vx, meteor.vy) || 1
          const tx = meteor.x - (meteor.vx / norm) * meteor.length
          const ty = meteor.y - (meteor.vy / norm) * meteor.length
          const grad = ctx.createLinearGradient(meteor.x, meteor.y, tx, ty)
          grad.addColorStop(0, `rgba(220, 248, 255, ${alpha.toFixed(2)})`)
          grad.addColorStop(0.35, `rgba(176, 134, 255, ${(alpha * 0.6).toFixed(2)})`)
          grad.addColorStop(1, 'rgba(0, 0, 0, 0)')
          ctx.strokeStyle = grad
          ctx.lineWidth = 2
          ctx.beginPath()
          ctx.moveTo(meteor.x, meteor.y)
          ctx.lineTo(tx, ty)
          ctx.stroke()
          return meteor.life < meteor.maxLife
        })
      }
    }

    if (reducedMotion) {
      renderFrame(0)
    } else {
      const tick = (time) => {
        renderFrame(time)
        rafId = window.requestAnimationFrame(tick)
      }
      rafId = window.requestAnimationFrame(tick)
    }

    window.addEventListener('resize', initScene)
    return () => {
      window.removeEventListener('resize', initScene)
      if (rafId) window.cancelAnimationFrame(rafId)
    }
  }, [theme, reducedMotion])

  if (theme === 'light') return null
  return <canvas ref={canvasRef} className="space-nebula-canvas" aria-hidden="true" />
}
