import { serve } from "https://deno.land/std@0.168.0/http/server.ts"

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

serve(async (req) => {
  // Handle CORS preflight requests
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  try {
    const { to, subject, prompt, useAI } = await req.json()

    let emailContent = prompt

    // If useAI is true, enhance the email with OpenAI
    if (useAI) {
      const openAIResponse = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${Deno.env.get('OPENAI_API_KEY')}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model: 'gpt-3.5-turbo',
          messages: [
            {
              role: 'system',
              content: 'You are a helpful assistant that writes professional emails. Enhance the user\'s draft while maintaining their intent.'
            },
            {
              role: 'user',
              content: `Write a professional email based on this: ${prompt}`
            }
          ],
          max_tokens: 500,
        }),
      })

      const aiData = await openAIResponse.json()
      emailContent = aiData.choices[0].message.content
    }

    // Send email using SendGrid
    const sendGridResponse = await fetch('https://api.sendgrid.com/v3/mail/send', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${Deno.env.get('SENDGRID_API_KEY')}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        personalizations: [
          {
            to: [{ email: to }],
            subject: subject,
          }
        ],
        from: {
          email: Deno.env.get('FROM_EMAIL') || 'test@example.com',
          name: 'Email Sender App'
        },
        content: [
          {
            type: 'text/html',
            value: `<p>${emailContent.replace(/\n/g, '<br>')}</p>`
          }
        ]
      }),
    })

    if (!sendGridResponse.ok) {
      const errorData = await sendGridResponse.json()
      throw new Error(errorData.errors?.[0]?.message || 'Failed to send email')
    }

    return new Response(
      JSON.stringify({ 
        success: true, 
        emailContent
      }),
      { 
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 200 
      }
    )

  } catch (error) {
    return new Response(
      JSON.stringify({ error: error.message }),
      { 
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 400 
      }
    )
  }
})