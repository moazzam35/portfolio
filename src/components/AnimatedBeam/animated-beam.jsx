import { forwardRef, useRef } from "react"
import { cn } from "../../lib/utils"
import { AnimatedBeam } from "./AnimatedBeam"
import "./animated-beam.css"
import figma from "../../assets/tech/figma.1.png"
import person from "../../assets/tech/person.png"
import js from "../../assets/tech/js.png"
import node from "../../assets/tech/node.png"
import mongodb from "../../assets/tech/mongodb.png"
import next from "../../assets/tech/nextjs.jpg"
import typescript from "../../assets/tech/typescript.png"
import SplitText from "../About/Split Text/SplitText"
import TextType from "../Hero/Rewrite Text/TextType"
import { SwarmSection, SwarmBlock, useSwarmOptional } from "../AgentSwarm"

const Circle = forwardRef(({ className, children }, ref) => {
  return (
    <div
      ref={ref}
      className={cn(
        "z-10 flex size-12 items-center justify-center rounded-full border-2 bg-white p-3 shadow-[0_0_20px_-12px_rgba(0,0,0,0.8)]",
        className
      )}
    >
      {children}
    </div>
  )
})

Circle.displayName = "Circle"

export function AnimatedBeamMultipleOutputDemo({ className }) {
  const containerRef = useRef(null)
  const figmaRef = useRef(null)
  const personRef = useRef(null)
  const jsRef = useRef(null)
  const nodeRef = useRef(null)
  const mongodbRef = useRef(null)
  const nextRef = useRef(null)
  const typescriptRef = useRef(null)

  const swarm = useSwarmOptional()
  const { isBlockRevealed, isSectionCompleted, reducedMotion } = swarm || {}
  const beamsVisible =
    !swarm ||
    isBlockRevealed?.("beam-node-person") ||
    isSectionCompleted?.("beam") ||
    reducedMotion

  const beamStyle = {
    opacity: beamsVisible ? 1 : 0,
    transition: "opacity 600ms cubic-bezier(0.16, 1, 0.3, 1)",
  }

  return (
    <SwarmSection name="beam" id="section-beam">
      <div className="animated-beam-wrapper">
        <div className="animated-beam-section">
          {/* Header */}
          <div className="beam-header">
            <SwarmBlock
              id="beam-heading"
              section="beam"
              wave={0}
              order={0}
              kind="box"
            >
              <TextType
                className="split-text"
                text={[
                  "Interface, API, data.",
                  "Built end to end.",
                  "React, Next.js, Node.",
                  "Shipped, not sketched.",
                ]}
              />
            </SwarmBlock>
            <SwarmBlock
              id="beam-desc"
              section="beam"
              wave={0}
              order={1}
              kind="text"
              fullText="I work across the stack: the interface people use, the API behind it, and the data underneath."
            >
              <SplitText
                text="I work across the stack: the interface people use, the API behind it, and the data underneath."
                tag="p"
              />
            </SwarmBlock>
          </div>

          {/* Beam Container — totally invisible until cursor draws the container box */}
          <SwarmBlock
            id="beam-container-shell"
            section="beam"
            wave={1}
            order={0}
            kind="box"
            style={{ width: "100%" }}
          >
            <div className={cn("beam-container", className)} ref={containerRef}>
              <div className="beam-grid">
                {/* Input: Figma */}
                <div className="beam-column">
                  <SwarmBlock
                    id="beam-node-figma"
                    section="beam"
                    wave={2}
                    order={0}
                    kind="box"
                  >
                    <Circle ref={figmaRef} className="circle-figma">
                      <img src={figma} alt="Figma" loading="lazy" decoding="async" />
                    </Circle>
                  </SwarmBlock>
                </div>

                {/* Center: Developer */}
                <div className="beam-column beam-column-center">
                  <SwarmBlock
                    id="beam-node-person"
                    section="beam"
                    wave={2}
                    order={1}
                    kind="box"
                  >
                    <Circle ref={personRef} className="circle-person">
                      <img src={person} alt="Developer" loading="lazy" decoding="async" />
                    </Circle>
                  </SwarmBlock>
                </div>

                {/* Output: Technologies */}
                <div className="beam-column beam-column-tech">
                  <SwarmBlock
                    id="beam-node-js"
                    section="beam"
                    wave={2}
                    order={2}
                    kind="box"
                  >
                    <Circle ref={jsRef} className="circle-tech">
                      <img src={js} alt="JavaScript" loading="lazy" decoding="async" />
                    </Circle>
                  </SwarmBlock>
                  <SwarmBlock
                    id="beam-node-node"
                    section="beam"
                    wave={2}
                    order={3}
                    kind="box"
                  >
                    <Circle ref={nodeRef} className="circle-tech">
                      <img src={node} alt="Node.js" loading="lazy" decoding="async" />
                    </Circle>
                  </SwarmBlock>
                  <SwarmBlock
                    id="beam-node-mongodb"
                    section="beam"
                    wave={2}
                    order={4}
                    kind="box"
                  >
                    <Circle ref={mongodbRef} className="circle-tech">
                      <img src={mongodb} alt="MongoDB" loading="lazy" decoding="async" />
                    </Circle>
                  </SwarmBlock>
                  <SwarmBlock
                    id="beam-node-next"
                    section="beam"
                    wave={2}
                    order={5}
                    kind="box"
                  >
                    <Circle ref={nextRef} className="circle-tech">
                      <img src={next} alt="Next.js" loading="lazy" decoding="async" />
                    </Circle>
                  </SwarmBlock>
                  <SwarmBlock
                    id="beam-node-ts"
                    section="beam"
                    wave={2}
                    order={6}
                    kind="box"
                  >
                    <Circle ref={typescriptRef} className="circle-tech">
                      <img src={typescript} alt="TypeScript" loading="lazy" decoding="async" />
                    </Circle>
                  </SwarmBlock>
                </div>
              </div>

              {/* Animated Beams — illuminate once the developer node is drawn */}
              {/* Input beam: Figma → Person */}
              <AnimatedBeam
                containerRef={containerRef}
                fromRef={figmaRef}
                toRef={personRef}
                duration={2}
                gradientStartColor="#b9562a"
                gradientStopColor="#e0a06c"
                style={beamStyle}
              />

              {/* Output beams: Person → Technologies */}
              <AnimatedBeam
                containerRef={containerRef}
                fromRef={personRef}
                toRef={jsRef}
                duration={2}
                gradientStartColor="#b9562a"
                gradientStopColor="#e0a06c"
                style={beamStyle}
              />
              <AnimatedBeam
                containerRef={containerRef}
                fromRef={personRef}
                toRef={nodeRef}
                duration={2}
                gradientStartColor="#b9562a"
                gradientStopColor="#e0a06c"
                style={beamStyle}
              />
              <AnimatedBeam
                containerRef={containerRef}
                fromRef={personRef}
                toRef={mongodbRef}
                duration={2}
                gradientStartColor="#b9562a"
                gradientStopColor="#e0a06c"
                style={beamStyle}
              />
              <AnimatedBeam
                containerRef={containerRef}
                fromRef={personRef}
                toRef={nextRef}
                duration={2}
                gradientStartColor="#b9562a"
                gradientStopColor="#e0a06c"
                style={beamStyle}
              />
              <AnimatedBeam
                containerRef={containerRef}
                fromRef={personRef}
                toRef={typescriptRef}
                duration={2}
                gradientStartColor="#b9562a"
                gradientStopColor="#e0a06c"
                style={beamStyle}
              />
            </div>
          </SwarmBlock>
        </div>
      </div>
    </SwarmSection>
  )
}
