/* eslint-disable @next/next/no-img-element -- the API already serves sized renditions; the Next optimiser is deliberately not used */
import type { ComponentProps } from 'react'
import { srcSet } from '@/features/catalog/image'
import type { ApiImage } from '@/features/catalog/types'
import { cn } from '@/lib/utils'

type Props = {
  image: Pick<ApiImage, 'url' | 'alt' | 'width' | 'height' | 'renditions'>
  /** The `sizes` attribute: how wide the image is at each breakpoint. */
  sizes: string
  /** The first, most visible image: loaded at once and with high priority. Others are lazy. */
  priority?: boolean
  /** Overrides the API's alt text; use "" for a purely decorative image. */
  alt?: string
  className?: string
} & Pick<ComponentProps<'img'>, 'id' | 'lang'>

/**
 * A plain `<img>` using the API's renditions in `srcset`. `width` and `height`
 * come from the original so the browser reserves the space before it loads.
 */
export function StoreImage({ image, sizes, priority = false, alt, className, ...rest }: Props) {
  return (
    <img
      src={image.url}
      srcSet={srcSet(image)}
      sizes={sizes}
      width={image.width}
      height={image.height}
      alt={alt ?? image.alt ?? ''}
      loading={priority ? 'eager' : 'lazy'}
      fetchPriority={priority ? 'high' : 'auto'}
      decoding="async"
      className={cn('block h-auto max-w-full', className)}
      {...rest}
    />
  )
}
