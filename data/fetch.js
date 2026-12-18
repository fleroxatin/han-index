// Retry short network interruptions and temporary errors while a Pages build propagates.
export async function getResource(url, options) {
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const response = await fetch(url, attempt ? {...options, cache: 'reload'} : options)
      if (response.ok || response.status < 500 || attempt === 2) return response
    } catch (error) {
      if (attempt === 2 || error.name === 'AbortError') throw error
    }
    await new Promise(done => setTimeout(done, attempt === 0 ? 350 : 1150))
  }
}
