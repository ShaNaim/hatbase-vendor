import { brandSpecs, productSvg, type ImageSpec } from '../make-images'
import { products } from './products'

/** File name of the n-th (1-based) image of a product. Uploads are matched by this name on re-runs. */
export const productImageFile = (slug: string, n: number) => `${slug}-${n}.webp`

export function allImageSpecs(): ImageSpec[] {
  const specs: ImageSpec[] = []
  for (const product of products) {
    product.images.forEach((image, i) => {
      specs.push({
        file: productImageFile(product.slug, i + 1),
        width: 1200,
        height: 1200,
        svg: productSvg(image, `${product.slug}${i}`),
      })
    })
  }
  return [...specs, ...brandSpecs()]
}
