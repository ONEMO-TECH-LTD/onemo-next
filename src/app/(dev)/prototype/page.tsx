'use client'

import dynamic from 'next/dynamic'
import { useState, useCallback, Suspense } from 'react'
import { useSearchParams } from 'next/navigation'
import { useGesture } from '@use-gesture/react'
import { useSceneStore } from './admin/sceneStore'
import { INITIAL_DESIGN } from './user/Toolbar'
import ShapedCutoutPanel from './user/ShapedCutoutPanel'
import ShapedEffectModel from './core/ShapedEffectModel'
import { createShapeProfile, DEFAULT_SHAPE_POINTS } from './core/shaped-geometry'
import type { DesignState, ShapeProfile } from './types'

// Dynamic imports — no SSR for 3D components
const EffectViewer = dynamic(() => import('./core/EffectViewer'), { ssr: false })
const AdminViewer = dynamic(() => import('./admin/AdminViewer'), { ssr: false })
const ColorPanel = dynamic(() => import('./user/ColorPanel'), { ssr: false })
const Toolbar = dynamic(() => import('./user/Toolbar'), { ssr: false })
const EditOverlay = dynamic(() => import('./user/EditOverlay'), { ssr: false })

const MIN_SCALE = 1.0
const MAX_SCALE = 4.0
const DRAG_SENSITIVITY = 0.001
const SCROLL_SENSITIVITY = 0.002
const SHAPED_PROTOTYPE_ARTWORK_URL = '/assets/test-artwork.png'

function PrototypePageInner() {
  const searchParams = useSearchParams()
  const [artworkUrl, setArtworkUrl] = useState<string | undefined>()
  const [isDragging, setIsDragging] = useState(false)
  const [isEditing, setIsEditing] = useState(false)
  const [designState, setDesignState] = useState<DesignState>(INITIAL_DESIGN)
  const [shapeProfile, setShapeProfile] = useState<ShapeProfile>(() => createShapeProfile(DEFAULT_SHAPE_POINTS, 'preset'))
  const { colors, setBackColor, setFrameColor, setBgColor } = useSceneStore()
  const [showColors, setShowColors] = useState(false)
  const sceneName = searchParams.get('scene')
  const shapeMode = searchParams.get('shape') === '1' || sceneName === 'shaped'
  const templateUrl = sceneName
    ? `/api/dev/scenes/${encodeURIComponent(shapeMode ? 'golden' : sceneName)}`
    : '/api/dev/scenes/golden'

  const handleFile = useCallback((file: File) => {
    if (!file.type.startsWith('image/')) return
    if (artworkUrl?.startsWith('blob:')) URL.revokeObjectURL(artworkUrl)
    setArtworkUrl(URL.createObjectURL(file))
    setDesignState(INITIAL_DESIGN)
  }, [artworkUrl])

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault()
    setIsDragging(false)
    const file = e.dataTransfer.files[0]
    if (file) handleFile(file)
  }, [handleFile])

  const bind = useGesture(
    {
      onDrag: ({ delta: [dx, dy], event }) => {
        if (!isEditing) return
        event.preventDefault()
        setDesignState((prev) => ({
          ...prev,
          offsetX: prev.offsetX + dx * DRAG_SENSITIVITY,
          offsetY: prev.offsetY - dy * DRAG_SENSITIVITY,
        }))
      },
      onPinch: ({ offset: [scale], event }) => {
        if (!isEditing) return
        event.preventDefault()
        setDesignState((prev) => ({
          ...prev,
          scale: Math.max(MIN_SCALE, Math.min(MAX_SCALE, scale)),
        }))
      },
      onWheel: ({ delta: [, dy], event }) => {
        if (!isEditing) return
        event.preventDefault()
        setDesignState((prev) => ({
          ...prev,
          scale: Math.max(MIN_SCALE, Math.min(MAX_SCALE, prev.scale - dy * SCROLL_SENSITIVITY)),
        }))
      },
    },
    {
      drag: { enabled: isEditing },
      pinch: { enabled: isEditing, scaleBounds: { min: MIN_SCALE, max: MAX_SCALE } },
      wheel: { enabled: isEditing },
      eventOptions: { passive: false },
    }
  )

  return (
    <div
      style={{ position: 'fixed', top: 0, left: 0, width: '100%', height: '100%', background: colors.bgColor, touchAction: isEditing ? 'none' : 'auto' }}
      onDrop={handleDrop}
      onDragOver={(e) => { e.preventDefault(); setIsDragging(true) }}
      onDragLeave={() => setIsDragging(false)}
      {...(isEditing ? bind() : {})}
    >
      {/* AdminViewer builds config from golden defaults → passes to core viewer */}
      <AdminViewer
        artworkUrl={artworkUrl}
        designState={designState}
        isEditing={isEditing}
        onTextureChange={setArtworkUrl}
        templateUrl={templateUrl}
      >
        {(config) => {
          const shapedArtworkUrl = artworkUrl || config.product.artworkSlot?.defaultUrl || SHAPED_PROTOTYPE_ARTWORK_URL

          return (
            <>
              <EffectViewer
                config={config}
                artworkUrl={artworkUrl}
                designState={designState}
                isEditing={shapeMode ? false : isEditing}
                modelOverride={shapeMode ? (
                  <ShapedEffectModel
                    artworkUrl={shapedArtworkUrl}
                    profile={shapeProfile}
                    scene={config.scene}
                    colors={config.colors}
                  />
                ) : undefined}
              />
              {shapeMode && (
                <ShapedCutoutPanel
                  artworkUrl={shapedArtworkUrl}
                  profile={shapeProfile}
                  onProfileChange={setShapeProfile}
                />
              )}
            </>
          )
        }}
      </AdminViewer>

      <div style={{
        position: 'absolute',
        top: 24,
        right: 24,
        zIndex: 14,
        display: 'flex',
        gap: 8,
        padding: 6,
        borderRadius: 999,
        background: 'rgba(0,0,0,0.42)',
        backdropFilter: 'blur(12px)',
      }}>
        <a href="/prototype?scene=golden" style={{
          padding: '8px 14px',
          borderRadius: 999,
          color: shapeMode ? 'rgba(255,255,255,0.72)' : '#111',
          background: shapeMode ? 'transparent' : '#fff',
          textDecoration: 'none',
          fontSize: 12,
          fontWeight: 700,
        }}>Standard</a>
        <a href="/prototype?scene=golden&shape=1" style={{
          padding: '8px 14px',
          borderRadius: 999,
          color: shapeMode ? '#111' : 'rgba(255,255,255,0.72)',
          background: shapeMode ? '#f5cf7e' : 'transparent',
          textDecoration: 'none',
          fontSize: 12,
          fontWeight: 700,
        }}>Shaped</a>
      </div>

      {/* User: color panel */}
      {showColors && (
        <ColorPanel
          backColor={colors.backColor}
          frameColor={colors.frameColor}
          bgColor={colors.bgColor}
          onBackColor={setBackColor}
          onFrameColor={setFrameColor}
          onBgColor={setBgColor}
        />
      )}

      {/* User: toolbar */}
      <Toolbar
        artworkUrl={shapeMode ? (artworkUrl || SHAPED_PROTOTYPE_ARTWORK_URL) : artworkUrl}
        isEditing={shapeMode ? false : isEditing}
        showColors={showColors}
        canEdit={!shapeMode}
        onFile={handleFile}
        onToggleEdit={() => setIsEditing((prev) => !prev)}
        onResetDesign={() => setDesignState(INITIAL_DESIGN)}
        onToggleColors={() => setShowColors((prev) => !prev)}
      />

      {/* User: edit mode overlay + drag indicator */}
      {!shapeMode && (
        <EditOverlay
          isEditing={isEditing}
          scale={designState.scale}
          isDragging={isDragging}
        />
      )}
    </div>
  )
}

export default function StudioPage() {
  return (
    <Suspense fallback={null}>
      <PrototypePageInner />
    </Suspense>
  )
}
