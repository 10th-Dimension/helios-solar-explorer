import * as THREE from 'three';
/** Resolution budget applies only to the Universe layer; UI and the Solar renderer keep their resolution. */
export class UniverseRenderBudget {
  private configured = false;
  private target = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: true });
  private scene = new THREE.Scene();
  private camera = new THREE.Camera();
  private material = new THREE.ShaderMaterial({
    depthTest: false,
    depthWrite: false,
    uniforms: { image: { value: this.target.texture } },
    vertexShader: `varying vec2 p;void main(){p=uv;gl_Position=vec4(position.xy,0,1);}`,
    fragmentShader: `varying vec2 p;uniform sampler2D image;void main(){gl_FragColor=texture2D(image,p);\n#include <colorspace_fragment>\n}`,
  });
  private overlayMaterial = new THREE.ShaderMaterial({
    depthTest: false,
    depthWrite: false,
    transparent: true,
    premultipliedAlpha: true,
    uniforms: { image: { value: this.target.texture } },
    vertexShader: this.material.vertexShader,
    // Unpremultiply for the output transform, then premultiply exactly once.
    fragmentShader: `varying vec2 p;uniform sampler2D image;void main(){gl_FragColor=texture2D(image,p);if(gl_FragColor.a>0.)gl_FragColor.rgb/=gl_FragColor.a;\n#include <colorspace_fragment>\ngl_FragColor.rgb*=gl_FragColor.a;}`,
  });
  constructor() {
    this.scene.add(
      new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.material),
    );
  }
  render(
    renderer: THREE.WebGLRenderer,
    scene: THREE.Scene,
    camera: THREE.Camera,
    cap: number,
    overlay = false,
  ) {
    if (!this.configured) {
      this.target.texture.type = renderer.extensions.has(
        'EXT_color_buffer_float',
      )
        ? THREE.HalfFloatType
        : THREE.UnsignedByteType;
      this.configured = true;
    }
    const size = renderer.getDrawingBufferSize(new THREE.Vector2());
    const w = Math.min(size.x, cap),
      h = Math.round((size.y * w) / size.x);
    if (this.target.width !== w || this.target.height !== h)
      this.target.setSize(w, h);
    const parent = renderer.getRenderTarget();
    const autoClear = renderer.autoClear;
    const clearAlpha = renderer.getClearAlpha();
    const clearColor = renderer.getClearColor(new THREE.Color());
    const background = scene.background;
    try {
      if (overlay) {
        scene.background = null;
        renderer.setClearColor(0x000000, 0);
        renderer.autoClear = true;
      }
      renderer.setRenderTarget(this.target);
      renderer.render(scene, camera);
      renderer.setRenderTarget(parent);
      if (overlay) {
        // Normal alpha blending into transparent black stores premultiplied RGB.
        // ONE / ONE_MINUS_SRC_ALPHA preserves it rather than multiplying twice.
        renderer.autoClear = false;
        (this.scene.children[0] as THREE.Mesh).material = this.overlayMaterial;
      }
      renderer.render(this.scene, this.camera);
    } finally {
      renderer.setRenderTarget(parent);
      renderer.autoClear = autoClear;
      renderer.setClearColor(clearColor, clearAlpha);
      scene.background = background;
      if (overlay) {
        (this.scene.children[0] as THREE.Mesh).material = this.material;
      }
    }
  }
  dispose() {
    this.target.dispose();
    this.material.dispose();
    this.overlayMaterial.dispose();
    (this.scene.children[0] as THREE.Mesh).geometry.dispose();
  }
}
