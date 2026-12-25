import { Component, type ReactNode } from 'react'

/** If one screen breaks, the rest of the app stays usable. Give it the screen as its key, so moving on clears it. */
export class Guard extends Component<{ onHome: () => void; children: ReactNode }, { broken: boolean }> {
  state = { broken: false }
  static getDerivedStateFromError() { return { broken: true } }
  render() {
    if (!this.state.broken) return this.props.children
    return (
      <section className="page">
        <div className="block" role="alert"><h2>This screen stopped working</h2><p>Your saved songs, settings and recordings are still on this device. Reload to try again, or go back to Home.</p>
          <div className="btns"><button onClick={() => location.reload()}>Reload</button><button onClick={this.props.onHome}>Go to Home</button></div></div>
      </section>
    )
  }
}
