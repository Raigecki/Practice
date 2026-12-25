import {
  CircuitState,
  DeliveryResult,
  DispatcherOptions,
  DuplicateEndpointError,
  SendResult,
  UnknownEndpointError,
  ValidationError,
  WebhookEvent,
} from "./types";

type Endpoint = {
  id: string,
  url: string
}

export class WebhookDispatcher {

  endpoints: Map<string, Endpoint>;
  subscriptions: Map<string, string[]>;
  events: Map<string, Set<string>>;
  options: DispatcherOptions;
  published: Map<string, Promise<DeliveryResult[]>>;


  constructor(options: DispatcherOptions) {
    this.endpoints = new Map()
    this.subscriptions = new Map()
    this.events = new Map()
    this.options = options
    this.published = new Map()
  }

  subscribe(endpointId: string, url: string, eventTypes: string[]): void {
    if (!endpointId || !url || !eventTypes || eventTypes.length === 0) {
      throw new ValidationError(endpointId)
    }

    const endpoint = this.endpoints.get(endpointId)
    if (endpoint) {
      throw new DuplicateEndpointError(endpointId)
    }
    else {
      this.endpoints.set(endpointId, {id: endpointId, url: url})
      this.subscriptions.set(endpointId, [...eventTypes])
      
      for (const et of eventTypes) {
        let endpointIds = this.events.get(et)
        if (!endpointIds) {
          endpointIds = new Set()
          this.events.set(et, endpointIds)
        }
        endpointIds.add(endpointId)
      }
    }
  }

  unsubscribe(endpointId: string): void {
    const sub = this.subscriptions.get(endpointId)
    if (!sub) {
      throw new UnknownEndpointError(endpointId)
    }
    else {
      const eventTypes = this.subscriptions.get(endpointId)

      this.endpoints.delete(endpointId)
      this.subscriptions.delete(endpointId)

      eventTypes?.forEach(eventType => this.events.get(eventType)?.delete(endpointId))
    }
  }

  async callSend(event: WebhookEvent,endpointId: string, url: string): Promise<DeliveryResult> {

    let attempts = 0;
    const maxAttempts = this.options.retry?.maxAttempts || 1
    let lastStatus: number | undefined;

    const {id: eventId, type, payload} = event
    let res: SendResult | undefined

    for (let i = 0; i < maxAttempts; i++) {
      try {
        res = await this.options.send(url, {
          eventId, 
          type,
          payload,
        })
      }
      catch {
        res = undefined
      }
      lastStatus = res?.status
      attempts++;

      if (!res || (res.status >= 500 && res.status < 600) || res.status === 429) {
        const baseDelay = this.options.retry?.baseDelayMs || 0
        const maxDelay = this.options.retry?.maxDelayMs || 0
        const delay = res?.status === 429 && res.retryAfterMs !== undefined ?
        res.retryAfterMs : 
        Math.min(baseDelay * 2**(attempts-1), maxDelay)

        if (attempts < maxAttempts) {
          await this.options.sleep?.(delay) ?? setTimeout(() => delay)
        }
      }
      else {
        break;
      }
    }
    return {
      endpointId,
      status: res && res.status >= 200 && res.status < 300 ? "delivered" : "failed",
      lastStatus,
      attempts,
    }
  }

  async publish(event: WebhookEvent): Promise<DeliveryResult[]> {

    const {id: eventId, type, payload} = event

    if (!event.id || !event.type) {
      throw new ValidationError("event id and type are required")
    }

    const publishedEvent = this.published.get(eventId)
    if (publishedEvent) {
      return publishedEvent
    }

    const allEndpoints = new Set([
      ...this.events.get("*") ?? [], 
      ...this.events.get(type) ?? []
    ])
    const allEndpointsArr = Array.from(allEndpoints || [])

    const sendPromises: Promise<DeliveryResult>[] = []
    for (const endId of allEndpointsArr) {
      const url = this.endpoints.get(endId)?.url ?? ""
      sendPromises.push(this.callSend(event, endId, url))
    }
    const deliveryResults = Promise.all(sendPromises).then(res => 
      res.sort((a, b) => a.endpointId.localeCompare(b.endpointId)));

    this.published.set(eventId, deliveryResults)
    
    return deliveryResults
  }

  /** Part 4 */
  circuitState(endpointId: string): CircuitState {
    throw new Error("not implemented");
  }
}
