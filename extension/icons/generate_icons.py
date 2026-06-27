"""Generate VibeCheck icons — speech bubble with purple-blue gradient"""
from PIL import Image, ImageDraw, ImageFont, ImageFilter
import math

def create_icon(size):
    """Create a speech bubble icon with purple-blue gradient at given size."""
    # Work at 4x resolution for quality
    scale = 4
    s = size * scale
    img = Image.new('RGBA', (s, s), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)
    
    # Create gradient background circle
    center = s // 2
    radius = int(s * 0.42)
    
    # Draw gradient circle pixel by pixel for smoothness
    for y in range(s):
        for x in range(s):
            dist = math.sqrt((x - center) ** 2 + (y - center) ** 2)
            if dist <= radius:
                # Gradient from purple (#8B5CF6) to blue (#3B82F6)
                t = (x + y) / (2 * s)  # diagonal gradient
                r = int(139 * (1 - t) + 59 * t)
                g = int(92 * (1 - t) + 130 * t)
                b = int(246 * (1 - t) + 246 * t)
                # Soft edge
                edge_dist = radius - dist
                alpha = min(255, int(edge_dist * scale * 2))
                img.putpixel((x, y), (r, g, b, alpha))
    
    # Draw speech bubble shape on top (white, semi-transparent)
    bubble_img = Image.new('RGBA', (s, s), (0, 0, 0, 0))
    bubble_draw = ImageDraw.Draw(bubble_img)
    
    # Main bubble body
    bx = int(s * 0.25)
    by = int(s * 0.22)
    bw = int(s * 0.75)
    bh = int(s * 0.62)
    bubble_radius = int(s * 0.12)
    
    bubble_draw.rounded_rectangle(
        [bx, by, bw, bh],
        radius=bubble_radius,
        fill=(255, 255, 255, 200)
    )
    
    # Speech bubble tail
    tail_points = [
        (int(s * 0.30), int(s * 0.58)),
        (int(s * 0.22), int(s * 0.75)),
        (int(s * 0.42), int(s * 0.58))
    ]
    bubble_draw.polygon(tail_points, fill=(255, 255, 255, 200))
    
    # Draw a small smiley face in the bubble
    face_cx = int(s * 0.50)
    face_cy = int(s * 0.40)
    eye_r = max(2, int(s * 0.03))
    
    # Eyes
    bubble_draw.ellipse(
        [face_cx - int(s*0.09) - eye_r, face_cy - int(s*0.03) - eye_r,
         face_cx - int(s*0.09) + eye_r, face_cy - int(s*0.03) + eye_r],
        fill=(100, 60, 180, 220)
    )
    bubble_draw.ellipse(
        [face_cx + int(s*0.09) - eye_r, face_cy - int(s*0.03) - eye_r,
         face_cx + int(s*0.09) + eye_r, face_cy - int(s*0.03) + eye_r],
        fill=(100, 60, 180, 220)
    )
    
    # Smile arc
    smile_bbox = [
        face_cx - int(s*0.08), face_cy + int(s*0.01),
        face_cx + int(s*0.08), face_cy + int(s*0.10)
    ]
    bubble_draw.arc(smile_bbox, start=10, end=170, fill=(100, 60, 180, 220), width=max(2, int(s*0.02)))
    
    # Composite bubble onto gradient
    img = Image.alpha_composite(img, bubble_img)
    
    # Downscale with high-quality resampling
    img = img.resize((size, size), Image.LANCZOS)
    
    return img

# Generate all sizes
sizes = [16, 32, 48, 128]
output_dir = '/home/admin/vibecheck/extension/icons'

for size in sizes:
    icon = create_icon(size)
    icon.save(f'{output_dir}/icon{size}.png', 'PNG')
    print(f'✓ Generated icon{size}.png')

print('\nAll icons generated successfully!')
