import { getRequestConfig } from 'next-intl/server'
import { isLocale, routing } from './routing'

export default getRequestConfig(async ({ requestLocale }) => {
  const requested = await requestLocale
  const locale = requested && isLocale(requested) ? requested : routing.defaultLocale
  return {
    locale,
    messages: (await import(`../../messages/${locale}.json`)).default,
    // Dates are shown in Bangladesh time whatever the server's zone is.
    timeZone: 'Asia/Dhaka',
  }
})
