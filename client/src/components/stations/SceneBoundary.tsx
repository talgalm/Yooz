import { Component, ReactNode } from 'react';

interface Props {
  children: ReactNode;
  onCrash: () => void;
}

interface State {
  crashed: boolean;
}

export default class SceneBoundary extends Component<Props, State> {
  state: State = { crashed: false };

  static getDerivedStateFromError(): State {
    return { crashed: true };
  }

  componentDidCatch(error: Error) {
    console.error('The station scene crashed:', error);
    this.props.onCrash();
  }

  render() {
    return this.state.crashed ? null : this.props.children;
  }
}
